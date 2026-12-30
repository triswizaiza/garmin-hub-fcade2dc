/**
 * Garmin Health & Performance Analytics Dashboard Application Logic
 * Modern, dynamic data rendering, AI coach intelligence, and interactive Chart.js visualizations
 */

let dashboardData = null;
let currentRange = 30; // default 30 days
let currentActivityFilter = "all";
let currentActivitySearch = "";
let currentActivitySort = "newest";
let selectedCompareActivityIds = [];
let activeKpiType = null;
let currentKpiTargetVal = null;
let activeRaceDistance = 5.0;

// Chart instances & interactive state
let stepsChart = null;
let bodyBatteryChart = null;
let sleepChart = null;
let rhrChart = null;
let recoveryCorrelationChart = null;
let sleepArchitectureChart = null;
let trainingLoadScatterChart = null;
let sleepDebtChart = null;
let strainRecoveryChart = null;
let correlationSleepMode = 'score';
if (typeof window !== "undefined") {
    window.correlationSleepMetric = 'score';
}
let bodyBatteryMode = 'peak';
let heatmapMode = 'steps';
let strainRecoveryMode = 'trend';
let journalImpactMetric = 'recovery';
let journalFormDirty = false;
let selectedJournalEnergy = null;
let selectedJournalTags = new Set();
let latestAnalyticsResult = null;
let selectedHeatmapDate = null;
let selectedSleepDate = null;
let sleepArchHistoryCache = [];
let diagnosticFilterMode = 'all';
let toastTimer = null;
let hasAnimatedInitialMetrics = false;
let activitiesDisplayLimit = 30;
let userCustomizedRacePace = false;
let selectedCycleDate = null;
let selectedRecoveryModel = "whoop_pure";
let selectedSleepPlannerMode = "peak";
let selectedSleepPlannerWakeTime = "06:00";
let selectedPaWindow = 7;
let activeLoadPromise = null;
let lastLoadCompletedAt = 0;
const LOAD_COOLDOWN_MS = 15000;

function firstFiniteNumber(...candidates) {
    for (const val of candidates) {
        if (val !== null && val !== undefined && val !== "" && Number.isFinite(Number(val))) {
            return Number(val);
        }
    }
    return null;
}

const DashboardFormatters = (() => {
    const MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

    function formatDateIndo(dateStr) {
        if (!dateStr) return "-";
        if (dateStr instanceof Date && Number.isFinite(dateStr.getTime())) {
            const d = dateStr.getDate();
            const m = MONTHS_ID[dateStr.getMonth()] || String(dateStr.getMonth() + 1);
            const y = dateStr.getFullYear();
            return `${d} ${m} ${y}`;
        }
        const str = String(dateStr).trim();
        const m = str.match(/(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return str || "-";
        const monthIdx = parseInt(m[2], 10) - 1;
        const day = parseInt(m[3], 10);
        return `${day} ${MONTHS_ID[monthIdx] || m[2]} ${m[1]}`;
    }

    function formatDateRangeIndo(startStr, endStr) {
        if (!startStr || !endStr) return "-";
        const m1 = String(startStr).match(/(\d{4})-(\d{2})-(\d{2})/);
        const m2 = String(endStr).match(/(\d{4})-(\d{2})-(\d{2})/);
        if (!m1 || !m2) return `${formatDateIndo(startStr)} – ${formatDateIndo(endStr)}`;
        const d1 = parseInt(m1[3], 10);
        const mo1 = MONTHS_ID[parseInt(m1[2], 10) - 1] || m1[2];
        const d2 = parseInt(m2[3], 10);
        const mo2 = MONTHS_ID[parseInt(m2[2], 10) - 1] || m2[2];
        if (m1[1] === m2[1]) {
            return `${d1} ${mo1} – ${d2} ${mo2} ${m2[1]}`;
        }
        return `${d1} ${mo1} ${m1[1]} – ${d2} ${mo2} ${m2[1]}`;
    }

    function formatTime24(input) {
        if (input === null || input === undefined || input === "") return "-";
        if (input instanceof Date) {
            if (!Number.isFinite(input.getTime())) return "-";
            const hh = String(input.getHours()).padStart(2, "0");
            const mm = String(input.getMinutes()).padStart(2, "0");
            return `${hh}:${mm}`;
        }
        if (typeof input === "number" && Number.isFinite(input)) {
            const dt = new Date(input);
            if (!Number.isFinite(dt.getTime())) return "-";
            return `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
        }
        const str = String(input).trim();
        const hm = str.match(/(?:T|\s|^)(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?/);
        if (hm) {
            return `${String(parseInt(hm[1], 10)).padStart(2, "0")}:${hm[2]}`;
        }
        const dt = new Date(str);
        if (Number.isFinite(dt.getTime())) {
            return `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
        }
        return "-";
    }

    function formatNumber(val, decimals = 0) {
        if (val === null || val === undefined || val === "" || !Number.isFinite(Number(val))) return "-";
        const num = Number(val);
        const dec = Math.max(0, Math.min(6, Number(decimals) || 0));
        const fixed = num.toFixed(dec);
        const parts = fixed.split(".");
        const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
        return parts.length > 1 ? `${intPart},${parts[1]}` : intPart;
    }

    function formatDuration(sec, mode = "long") {
        if (sec === null || sec === undefined || !Number.isFinite(Number(sec)) || Number(sec) <= 0) return "-";
        const totalSec = Math.round(Number(sec));
        if (mode === "hms") {
            const hrs = Math.floor(totalSec / 3600);
            const mins = Math.floor((totalSec % 3600) / 60);
            const secs = totalSec % 60;
            if (hrs > 0) return `${hrs}j ${mins}m ${secs}s`;
            return `${mins}m ${secs}s`;
        }
        const totalMin = Math.round(totalSec / 60);
        const hrs = Math.floor(totalMin / 60);
        const mins = totalMin % 60;
        if (mode === "compact") {
            if (hrs > 0 && mins > 0) return `${hrs}j ${mins}m`;
            if (hrs > 0) return `${hrs}j`;
            return `${mins}m`;
        }
        if (hrs > 0 && mins > 0) return `${hrs} jam ${mins} menit`;
        if (hrs > 0) return `${hrs} jam`;
        return `${mins} menit`;
    }

    function formatBiometric(kind, val) {
        const hasVal = val !== null && val !== undefined && val !== "" && Number.isFinite(Number(val));
        const numStr = hasVal ? formatNumber(Math.round(Number(val)), 0) : "-";
        if (kind === "hrv") return hasVal ? `HRV ${numStr} ms` : "HRV -";
        if (kind === "rhr") return hasVal ? `RHR ${numStr} bpm` : "RHR -";
        if (kind === "bb") return hasVal ? `Body Battery ${numStr}/100` : "Body Battery -";
        if (kind === "spo2_sleep") return hasVal ? `SpO2 Tidur ${numStr}%` : "SpO2 Tidur -";
        if (kind === "spo2_daily") return hasVal ? `SpO2 Harian ${numStr}%` : "SpO2 Harian -";
        if (kind === "sleep") return hasVal ? `Tidur ${numStr}%` : "Tidur -";
        return hasVal ? numStr : "-";
    }

    function formatSleepNeedPct(pct) {
        if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) return "-";
        return `${Math.round(Number(pct))}% kebutuhan tidur`;
    }

    function formatSyncAgo(isoStr) {
        if (!isoStr) return "Disinkronkan (Google Drive)";
        const genDate = new Date(isoStr);
        if (!Number.isFinite(genDate.getTime())) return "Disinkronkan (Google Drive)";
        const diffSec = Math.max(0, Math.floor((Date.now() - genDate.getTime()) / 1000));
        if (diffSec < 60) return "Disinkronkan baru saja";
        if (diffSec < 3600) return `Disinkronkan ${Math.floor(diffSec / 60)} menit lalu`;
        if (diffSec < 86400) return `Disinkronkan ${Math.floor(diffSec / 3600)} jam lalu`;
        return `Disinkronkan ${formatDateIndo(genDate)}`;
    }

    function normalizeBadgeName(name) {
        if (!name || typeof name !== "string") return "Achievement";
        const fixedTypo = name.replace(/Well-Oilded/gi, "Well-Oiled");
        const preserveUpper = new Set(["20K", "15K", "10K", "5K", "VO2", "HR", "PR", "AZM", "HRV", "RHR"]);
        return fixedTypo
            .trim()
            .split(/\s+/)
            .map(word => word
                .split("-")
                .map(seg => {
                    const upper = seg.toUpperCase();
                    if (preserveUpper.has(upper)) return upper;
                    if (!seg) return seg;
                    return seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase();
                })
                .join("-")
            )
            .join(" ");
    }

    return Object.freeze({
        formatDateIndo,
        formatDateRangeIndo,
        formatTime24,
        formatNumber,
        formatDuration,
        formatBiometric,
        formatSleepNeedPct,
        formatSyncAgo,
        normalizeBadgeName
    });
})();

function getScoreTone(score) {
    if (score === null || score === undefined || score === "" || !Number.isFinite(Number(score))) {
        return { zone: "calibrating", cssClass: "tone-fjord", hexToken: "--accent-fjord", label: "Data Tidak Lengkap" };
    }
    const s = Number(score);
    if (s >= 67) {
        return { zone: "pine", cssClass: "tone-pine", hexToken: "--accent-pine", label: "Optimal" };
    }
    if (s >= 34) {
        return { zone: "ochre", cssClass: "tone-ochre", hexToken: "--accent-ochre", label: "Moderat" };
    }
    return { zone: "oxblood", cssClass: "tone-oxblood", hexToken: "--accent-oxblood", label: "Rendah" };
}

function roundPercentagesLargestRemainder(countsInput) {
    const isArray = Array.isArray(countsInput);
    const keys = isArray ? countsInput.map((_, i) => i) : Object.keys(countsInput || {});
    const counts = keys.map(k => Math.max(0, Number(countsInput[k]) || 0));
    const total = counts.reduce((s, v) => s + v, 0);

    if (total <= 0) {
        if (isArray) return counts.map(() => 0);
        const zeroOut = {};
        keys.forEach(k => { zeroOut[k] = 0; });
        return zeroOut;
    }

    const items = keys.map((k, idx) => {
        const exact = (counts[idx] / total) * 100;
        const floored = Math.floor(exact);
        return { key: k, idx, count: counts[idx], floored, rem: exact - floored };
    });

    const floorSum = items.reduce((s, x) => s + x.floored, 0);
    const remaining = Math.max(0, 100 - floorSum);
    const sortedForRem = [...items].sort((a, b) => {
        if (Math.abs(b.rem - a.rem) > 1e-12) return b.rem - a.rem;
        if (b.count !== a.count) return b.count - a.count;
        return a.idx - b.idx;
    });
    for (let i = 0; i < remaining && i < sortedForRem.length; i++) {
        sortedForRem[i].floored += 1;
    }

    if (isArray) {
        const outArr = new Array(keys.length).fill(0);
        items.forEach(it => { outArr[it.idx] = it.floored; });
        return outArr;
    }
    const outObj = {};
    items.forEach(it => { outObj[it.key] = it.floored; });
    return outObj;
}

if (typeof window !== "undefined") {
    window.DashboardFormatters = DashboardFormatters;
    window.getScoreTone = getScoreTone;
    window.roundPercentagesLargestRemainder = roundPercentagesLargestRemainder;
}

// =============================================================================
// R2: DYNAMIC METRIC COUNT-UP ANIMATION ENGINE
// =============================================================================

// Concurrency tracker: stores active requestAnimationFrame handle & generation token per DOM element
const activeCountUpMap = new WeakMap();
const activeCountUpElements = new Set();
const countUpTokenMap = new WeakMap();

function cancelCountUpAnimation(target) {
    const element = (typeof target === 'string' && typeof document !== 'undefined')
        ? document.querySelector(target)
        : target;
    if (!element) return;
    const nextToken = (countUpTokenMap.get(element) || 0) + 1;
    countUpTokenMap.set(element, nextToken);
    if (activeCountUpMap.has(element)) {
        if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
            window.cancelAnimationFrame(activeCountUpMap.get(element));
        }
        activeCountUpMap.delete(element);
    }
    activeCountUpElements.delete(element);
    if (element.classList && typeof element.classList.remove === 'function') {
        element.classList.remove('counting-active');
    }
}

function cancelAllCountUpAnimations() {
    Array.from(activeCountUpElements).forEach((el) => cancelCountUpAnimation(el));
    activeCountUpElements.clear();
}

/**
 * Cubic ease-out interpolation
 * @param {number} t - Normalized progress [0, 1]
 * @returns {number}
 */
function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
}

/**
 * Format numeric value according to metric style
 * @param {number} val
 * @param {'locale-int'|'int'|'decimal-1'} format
 * @returns {string}
 */
function formatMetricValue(val, format) {
    if (val === null || val === undefined || isNaN(val)) {
        return "--";
    }
    const num = Number(val);
    if (format === 'locale-int') {
        return Math.round(num).toLocaleString('id-ID');
    }
    if (format === 'decimal-1') {
        return DashboardFormatters.formatNumber(num, 1);
    }
    return String(Math.round(num));
}

/**
 * Smoothly interpolates an element's text content from startValue to targetValue.
 * 
 * @param {HTMLElement|string} target - Element or selector
 * @param {number} targetValue - Destination value
 * @param {Object} [options]
 * @param {number} [options.duration=750] - Duration in ms (~600-800ms)
 * @param {number} [options.startValue=0] - Initial value
 * @param {'locale-int'|'int'|'decimal-1'} [options.format='int'] - Format type
 * @param {Function} [options.onComplete] - Completion callback
 */
function animateCountUp(target, targetValue, options = {}) {
    const element = typeof target === 'string' ? document.querySelector(target) : target;
    if (!element) return;

    if (targetValue === null || targetValue === undefined || isNaN(Number(targetValue))) {
        cancelCountUpAnimation(element);
        element.textContent = "--";
        return;
    }

    const numTarget = Number(targetValue);
    const {
        duration = 750,
        startValue = 0,
        format = 'int',
        onComplete = null
    } = options;

    const formattedFinal = formatMetricValue(numTarget, format);

    // 1. Accessibility & Headless/Environment Check:
    // Only honor prefers-reduced-motion in headless test environments or when explicitly opted in via data-reduced-motion="true"
    // so Windows MinAnimate=0 does not suppress browser animations.
    const isExplicitReducedMotion = typeof document === 'undefined' ||
        !document.documentElement ||
        (document.documentElement.getAttribute && document.documentElement.getAttribute('data-reduced-motion') === 'true');
    const prefersReducedMotion = isExplicitReducedMotion &&
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hasRAF = typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function';

    if (prefersReducedMotion || !hasRAF) {
        cancelCountUpAnimation(element);
        element.textContent = formattedFinal;
        if (typeof onComplete === 'function') onComplete();
        return;
    }

    // 2. Prevent concurrent animation collisions: cancel any existing animation and advance token
    cancelCountUpAnimation(element);
    const runToken = countUpTokenMap.get(element) || 1;

    // 3. Set starting value immediately and activate highlight glow
    element.textContent = formatMetricValue(startValue, format);
    if (element.classList && typeof element.classList.add === 'function') {
        element.classList.add('counting-active');
    }

    const startTime = (typeof performance !== 'undefined' && performance.now)
        ? performance.now()
        : Date.now();

    function step(timestamp) {
        if (countUpTokenMap.get(element) !== runToken) {
            return;
        }
        const currentTime = (typeof performance !== 'undefined' && performance.now)
            ? timestamp
            : Date.now();
        const elapsed = currentTime - startTime;
        const progress = Math.min(Math.max(elapsed / duration, 0), 1);
        const easedProgress = easeOutCubic(progress);

        if (progress < 1) {
            const currentNumeric = startValue + (numTarget - startValue) * easedProgress;
            element.textContent = formatMetricValue(currentNumeric, format);
            if (countUpTokenMap.get(element) !== runToken) {
                return;
            }
            const frameId = window.requestAnimationFrame(step);
            activeCountUpMap.set(element, frameId);
            activeCountUpElements.add(element);
        } else {
            // Guarantee exact final settled string with zero corruption
            element.textContent = formattedFinal;
            if (element.classList && typeof element.classList.remove === 'function') {
                element.classList.remove('counting-active');
            }
            activeCountUpMap.delete(element);
            activeCountUpElements.delete(element);
            if (typeof onComplete === 'function') onComplete();
        }
    }

    const initialFrameId = window.requestAnimationFrame(step);
    activeCountUpMap.set(element, initialFrameId);
    activeCountUpElements.add(element);
}

function parseDisplayedMetricValue(el, format) {
    if (!el || typeof el.textContent !== 'string') return 0;
    const raw = el.textContent.trim();
    if (!raw || raw === '--') return 0;
    const normalized = format === 'locale-int'
        ? raw.replace(/\./g, '').replace(',', '.')
        : raw.replace(',', '.');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Triggers coordinated count-up animations on all 7 primary dashboard metrics.
 * @param {Object} data - DASHBOARD_DATA payload
 * @param {Object} [options]
 * @param {Object} [options.startValues] - Optional map of element ID -> start numeric value
 */
function triggerMetricCountUpAnimations(data, options = {}) {
    if (!data) return;

    const activeDate = (typeof selectedCycleDate === "string" && selectedCycleDate) ? selectedCycleDate : null;
    const metrics = (typeof GarminAnalyticsEngine !== "undefined" && typeof GarminAnalyticsEngine.getMetricsForDate === "function")
        ? GarminAnalyticsEngine.getMetricsForDate(activeDate, data, latestAnalyticsResult)
        : null;
    const latest = (metrics && metrics.day)
        || (data.daily_history && data.daily_history.find(d => d.total_steps !== null || d.resting_hr !== null))
        || (data.daily_history && data.daily_history[0])
        || {};
    const perf = data.performance_metrics || {};
    const startValues = (options && options.startValues) ? options.startValues : null;
    const getStart = (id, fallbackVal = 0) => (
        startValues && Object.prototype.hasOwnProperty.call(startValues, id) && Number.isFinite(startValues[id])
            ? startValues[id]
            : fallbackVal
    );

    const animDuration = 750; // ms (~600-800ms)

    // 1. #valSteps (Locale formatted integer, e.g. "5.069")
    const stepsEl = document.getElementById("valSteps");
    if (stepsEl) {
        const stepsVal = metrics ? metrics.steps : firstFiniteNumber(latest.total_steps);
        if (stepsVal !== null) {
            animateCountUp(stepsEl, stepsVal, {
                duration: animDuration,
                startValue: getStart("valSteps", 0),
                format: 'locale-int'
            });
        } else {
            cancelCountUpAnimation(stepsEl);
            stepsEl.textContent = "-";
        }
    }

    // 2. #valBodyBattery (Integer, e.g. "16")
    const bbEl = document.getElementById("valBodyBattery");
    if (bbEl) {
        const bbTarget = metrics
            ? firstFiniteNumber(metrics.bodyBatteryLatest, metrics.bodyBatteryMax)
            : firstFiniteNumber(latest.body_battery_latest, latest.body_battery_max);
        if (bbTarget !== null) {
            animateCountUp(bbEl, bbTarget, {
                duration: animDuration,
                startValue: getStart("valBodyBattery", 0),
                format: 'int'
            });
        } else {
            cancelCountUpAnimation(bbEl);
            bbEl.textContent = "-";
        }
    }

    // 3. #valSleepScore (Integer, e.g. "52")
    const sleepEl = document.getElementById("valSleepScore");
    if (sleepEl) {
        const sleepTarget = metrics ? metrics.sleepScore : firstFiniteNumber(latest.sleep_score);
        if (sleepTarget !== null) {
            animateCountUp(sleepEl, sleepTarget, {
                duration: animDuration,
                startValue: getStart("valSleepScore", 0),
                format: 'int'
            });
        } else {
            cancelCountUpAnimation(sleepEl);
            sleepEl.textContent = "-";
        }
    }

    // 4. #valRHR (Integer, e.g. "58")
    const rhrEl = document.getElementById("valRHR");
    if (rhrEl) {
        const rhrTarget = metrics ? metrics.rhr : firstFiniteNumber(latest.resting_hr);
        if (rhrTarget !== null) {
            animateCountUp(rhrEl, rhrTarget, {
                duration: animDuration,
                startValue: getStart("valRHR", 0),
                format: 'int'
            });
        } else {
            cancelCountUpAnimation(rhrEl);
            rhrEl.textContent = "-";
        }
    }

    // 5. #perfVO2Max (Float 1 decimal, e.g. "48.0")
    const vo2El = document.getElementById("perfVO2Max");
    if (vo2El) {
        const vo2Target = firstFiniteNumber(perf.vo2_max_run);
        if (vo2Target !== null) {
            animateCountUp(vo2El, vo2Target, {
                duration: animDuration,
                startValue: getStart("perfVO2Max", 0),
                format: 'decimal-1'
            });
        } else {
            cancelCountUpAnimation(vo2El);
            vo2El.textContent = "-";
        }
    }

    // 6. #perfFitnessAge (Integer, e.g. "19")
    const fageEl = document.getElementById("perfFitnessAge");
    if (fageEl) {
        const fageRaw = firstFiniteNumber(perf.fitness_age);
        if (fageRaw !== null) {
            animateCountUp(fageEl, Math.round(fageRaw), {
                duration: animDuration,
                startValue: getStart("perfFitnessAge", 0),
                format: 'int'
            });
        } else {
            cancelCountUpAnimation(fageEl);
            fageEl.textContent = "-";
        }
    }

    // 7. #readinessScoreVal / #readinessScore (Integer, e.g. "60")
    const readinessEl = document.getElementById("readinessScoreVal") || document.getElementById("readinessScore");
    if (readinessEl) {
        const rawReadiness = (readinessEl.dataset && readinessEl.dataset.target != null && readinessEl.dataset.target !== "")
            ? readinessEl.dataset.target
            : readinessEl.textContent;
        const parsedReadiness = parseInt(rawReadiness, 10);
        if (Number.isFinite(parsedReadiness)) {
            animateCountUp(readinessEl, parsedReadiness, {
                duration: animDuration,
                startValue: getStart("readinessScoreVal", 0),
                format: 'int'
            });
        }
    }
}

// Initialize Dashboard
if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", () => {
        setupTabNavigation();
        setupEventListeners();
        setupKpiDrilldown();
        setupWhatIfSimulator();
        setupRacePaceCalculator();
        setupSpotlightAndTilt();
        setupChartBreakpointResize();
        loadDashboardData();

        // Auto-sync polling every 15 seconds so new data is picked up immediately when sync finishes
        setInterval(() => {
            loadDashboardData();
        }, 15000);

        // Auto-sync whenever user switches back to this tab or focuses the window (with 15s cooldown)
        window.addEventListener("focus", () => {
            if (Date.now() - lastLoadCompletedAt >= LOAD_COOLDOWN_MS) {
                loadDashboardData();
            }
        });
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible" && (Date.now() - lastLoadCompletedAt >= LOAD_COOLDOWN_MS)) {
                loadDashboardData();
            }
        });
    });
}

function resizeChartsSafely(charts) {
    const runResize = () => {
        charts.forEach(chart => {
            if (chart && typeof chart.resize === "function") {
                try {
                    chart.resize();
                } catch (e) {
                    // Ignore resize failures in headless/mock contexts
                }
            }
        });
    };
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(runResize);
    } else {
        runResize();
    }
}

function setupChartBreakpointResize() {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    let lastCompact = isCompactViewport();
    let lastNarrow = isVeryNarrowViewport();
    let resizeTimer = null;

    window.addEventListener("resize", () => {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            const nextCompact = isCompactViewport();
            const nextNarrow = isVeryNarrowViewport();
            if (nextCompact !== lastCompact || nextNarrow !== lastNarrow) {
                lastCompact = nextCompact;
                lastNarrow = nextNarrow;
                if (dashboardData) {
                    renderChartsOverview();
                    renderTrainingLoadScatterChart(dashboardData && dashboardData.activities ? dashboardData.activities : []);
                }
            }
        }, 160);
    });
}

function switchToTab(tabId) {
    const tabButtons = document.querySelectorAll(".tab-btn");
    const tabContents = document.querySelectorAll(".tab-content");
    if (!tabButtons || !tabContents) return;

    tabButtons.forEach(b => {
        if (b.classList) b.classList.remove("active");
        if (typeof b.removeAttribute === "function") b.removeAttribute("aria-current");
    });
    tabContents.forEach(c => {
        if (c.classList) c.classList.remove("active");
    });

    tabButtons.forEach(b => {
        if (b.dataset && b.dataset.tab === tabId) {
            if (b.classList) b.classList.add("active");
            if (typeof b.setAttribute === "function") b.setAttribute("aria-current", "page");
        }
    });
    const targetContent = document.getElementById(tabId);
    if (targetContent && targetContent.classList) {
        targetContent.classList.add("active");
    }
    if (tabId === "tab-overview") {
        resizeChartsSafely([
            stepsChart,
            bodyBatteryChart,
            sleepChart,
            rhrChart,
            recoveryCorrelationChart,
            sleepArchitectureChart,
            sleepDebtChart
        ]);
    } else if (tabId === "tab-insights") {
        resizeChartsSafely([strainRecoveryChart]);
    } else if (tabId === "tab-performance") {
        resizeChartsSafely([trainingLoadScatterChart]);
    }
    setupSpotlightAndTilt();
}

function setupTabNavigation() {
    const tabButtons = document.querySelectorAll(".tab-btn");
    const mainTabs = typeof document !== "undefined" ? document.getElementById("mainTabs") : null;
    let initialMainTabsTop = 70;
    if (mainTabs && typeof mainTabs.getBoundingClientRect === "function") {
        const initialScrollY = (typeof window !== "undefined" && typeof window.scrollY === "number") ? window.scrollY : 0;
        const rectTop = mainTabs.getBoundingClientRect().top;
        if (Number.isFinite(rectTop)) {
            initialMainTabsTop = Math.max(40, Math.round(rectTop + initialScrollY));
        }
    }

    tabButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            const targetTab = btn.dataset ? btn.dataset.tab : null;
            if (targetTab) {
                switchToTab(targetTab);
            }
            if (
                typeof window !== "undefined" &&
                typeof window.scrollY === "number" &&
                typeof window.scrollTo === "function" &&
                window.scrollY > initialMainTabsTop
            ) {
                const isReduced = typeof document !== "undefined" &&
                    document.documentElement &&
                    typeof document.documentElement.getAttribute === "function" &&
                    document.documentElement.getAttribute("data-reduced-motion") === "true";
                window.scrollTo({
                    top: 0,
                    behavior: isReduced ? "auto" : "smooth"
                });
            }
        });
    });
}

function setupEventListeners() {
    // Range selector buttons
    const rangeButtons = document.querySelectorAll(".range-btn");
    rangeButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            rangeButtons.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            currentRange = parseInt(btn.dataset.days, 10);
            renderChartsOverview();
        });
    });

    // Refresh button
    const refreshBtn = document.getElementById("refreshBtn");
    if (refreshBtn) {
        refreshBtn.addEventListener("click", () => {
            if (refreshBtn.classList.contains("loading")) return; // Prevent spamming while animation/fetch in flight
            refreshBtn.classList.add("loading");
            loadDashboardData(() => {
                refreshBtn.classList.remove("loading");
            }, true); // force re-render
        });
    }

    // Activity filter pills
    const filterPills = document.querySelectorAll(".filter-pill");
    filterPills.forEach(pill => {
        pill.addEventListener("click", () => {
            filterPills.forEach(p => p.classList.remove("active"));
            pill.classList.add("active");
            currentActivityFilter = pill.dataset.type;
            activitiesDisplayLimit = 30;
            renderActivities();
        });
    });

    const loadMoreBtn = document.getElementById("loadMoreActivitiesBtn");
    if (loadMoreBtn) {
        loadMoreBtn.addEventListener("click", () => {
            activitiesDisplayLimit += 30;
            renderActivities();
        });
    }

    // Activity Detail Modal setup
    setupActivityModal();

    // Recovery Correlation setup
    setupRecoveryCorrelation();

    // Activity Toolbar setup
    setupActivityToolbar();

    // M2 Interactive Telemetry Modules
    setupBodyBatteryModeToggle();
    setupSleepArchitectureControls();
    setupTelemetryHeatmapControls();
    setupDiagnosticFilters();
    setupWeeklyBlueprintChecklist();
    setupExportSnapshot();
    setupGlobalKeyboardShortcuts();
    setupFivePillarControls();
    setupWhoopEditionControls();
    setupOverflowMenu();
    setupRecoveryMethodModal();
    setupCollapsibleDrawers();
    setupJumpLinks();
    setupCoachTopJournalBtn();
    setupRecoveryFlowModal();
    setupReadinessBaselineModal();
}

function injectDashboardScript(srcUrl) {
    return new Promise((resolve) => {
        if (typeof document === "undefined" || !document.head) {
            resolve(false);
            return;
        }
        const oldScript = document.getElementById("dynamicDataScript");
        if (oldScript) oldScript.remove();

        const script = document.createElement("script");
        script.id = "dynamicDataScript";
        script.src = srcUrl;
        script.onload = () => resolve(Boolean(window.GARMIN_DASHBOARD_DATA));
        script.onerror = () => resolve(false);
        document.head.appendChild(script);
    });
}

async function loadDashboardData(callback, forceRender = false) {
    if (activeLoadPromise) {
        await activeLoadPromise;
        if (callback) callback();
        return;
    }

    let loaded = false;

    const applyData = (data) => {
        if (data && typeof data === "object") {
            const hasChanged = !dashboardData || dashboardData.generated_at !== data.generated_at;
            dashboardData = data;
            if (hasChanged || forceRender) {
                renderAllDashboardSections();
            } else {
                updateSyncStatusDisplay();
            }
            loaded = true;
            return true;
        }
        return false;
    };

    activeLoadPromise = (async () => {
        const isFileProtocol = typeof window !== "undefined" && window.location && window.location.protocol === "file:";

        if (!isFileProtocol) {
            // HTTP/HTTPS: Single primary JSON fetch (fallback script injection ONLY if primary fetch fails)
            try {
                const fetchOpts = forceRender ? { cache: "no-store" } : undefined;
                const response = await fetch("../data/dashboard_data.json", fetchOpts);
                if (response && response.ok) {
                    const data = await response.json();
                    applyData(data);
                }
            } catch (error) {
                // Fall through to fallback script injection
            }

            if (!loaded) {
                const okPrimaryJs = await injectDashboardScript("dashboard_data.js");
                if (okPrimaryJs && window.GARMIN_DASHBOARD_DATA) {
                    applyData(window.GARMIN_DASHBOARD_DATA);
                }
                if (!loaded) {
                    const okBackupJs = await injectDashboardScript("../data/dashboard_data.js");
                    if (okBackupJs && window.GARMIN_DASHBOARD_DATA) {
                        applyData(window.GARMIN_DASHBOARD_DATA);
                    }
                }
            }
        } else {
            // file:// protocol: ZERO fetch() calls; inject dashboard_data.js once (cache-bust only on manual Refresh)
            if (!forceRender && window.GARMIN_DASHBOARD_DATA && typeof window.GARMIN_DASHBOARD_DATA === "object") {
                applyData(window.GARMIN_DASHBOARD_DATA);
            }
            if (!loaded) {
                const suffix = forceRender ? `?t=${Date.now()}` : "";
                const okPrimaryJs = await injectDashboardScript(`dashboard_data.js${suffix}`);
                if (okPrimaryJs && window.GARMIN_DASHBOARD_DATA) {
                    applyData(window.GARMIN_DASHBOARD_DATA);
                }
                if (!loaded) {
                    const okBackupJs = await injectDashboardScript(`../data/dashboard_data.js${suffix}`);
                    if (okBackupJs && window.GARMIN_DASHBOARD_DATA) {
                        applyData(window.GARMIN_DASHBOARD_DATA);
                    }
                }
            }
        }

        if (!loaded && window.GARMIN_DASHBOARD_DATA && typeof window.GARMIN_DASHBOARD_DATA === "object") {
            applyData(window.GARMIN_DASHBOARD_DATA);
        }

        if (!loaded) {
            showDataLoadNotice("Gagal memuat data. Jalankan run_sync.bat terlebih dahulu.");
        } else {
            updateSyncStatusDisplay();
        }
    })();

    try {
        await activeLoadPromise;
    } finally {
        activeLoadPromise = null;
        lastLoadCompletedAt = Date.now();
    }

    if (callback) callback();
}

function updateSyncStatusDisplay() {
    if (!dashboardData || !dashboardData.generated_at) {
        showDataLoadNotice("Disinkronkan (Google Drive)");
        return;
    }
    showDataLoadNotice(DashboardFormatters.formatSyncAgo(dashboardData.generated_at));
}

function showDataLoadNotice(msg) {
    const banner = document.getElementById("syncStatusText");
    if (banner && msg) {
        banner.textContent = msg;
    }
    syncOverflowMobileControls();
}

function getActiveCycleDate() {
    if (!dashboardData || !Array.isArray(dashboardData.daily_history) || dashboardData.daily_history.length === 0) {
        return null;
    }
    const dates = dashboardData.daily_history.map(d => d && d.calendar_date).filter(Boolean);
    if (selectedCycleDate && dates.includes(selectedCycleDate)) {
        return selectedCycleDate;
    }
    if (latestAnalyticsResult && latestAnalyticsResult.latestDate && dates.includes(latestAnalyticsResult.latestDate)) {
        return latestAnalyticsResult.latestDate;
    }
    if (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.getMetricsForDate) {
        const latestM = GarminAnalyticsEngine.getMetricsForDate(null, dashboardData, latestAnalyticsResult);
        if (latestM && latestM.dateStr) return latestM.dateStr;
    }
    return dates[0] || null;
}

function setSelectedCycleDate(dateStr) {
    selectedCycleDate = dateStr || null;
    if (!dashboardData) return;
    cancelAllCountUpAnimations();

    const activeDate = getActiveCycleDate();
    const metrics = (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.getMetricsForDate)
        ? GarminAnalyticsEngine.getMetricsForDate(activeDate, dashboardData, latestAnalyticsResult)
        : null;
    const activeDay = (metrics && metrics.day) ? metrics.day : { calendar_date: activeDate };

    const setJournalInputForCycle = !isJournalFormActiveOrDirty();
    renderKPIs(activeDay, dashboardData.daily_history || []);
    renderChartsOverview();
    renderTelemetryHeatmap();
    renderAICoachIntelligence();
    renderPerformanceTab();
    renderFivePillarsUI();
    if (setJournalInputForCycle && activeDate) {
        const dateInput = document.getElementById("journalDateInput");
        if (dateInput && !isJournalFormActiveOrDirty()) {
            dateInput.value = activeDate;
            const store = (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.readJournalStore)
                ? GarminAnalyticsEngine.readJournalStore()
                : null;
            const entriesMap = store && store.entries ? store.entries : {};
            syncJournalFormControlsFromEntry(activeDate, entriesMap[activeDate] || null);
        }
    }
    if (activeKpiType) {
        openKpiDrilldown(activeKpiType, false);
    }
}

function renderAllDashboardSections() {
    if (!dashboardData) return;

    const prevMetricValues = hasAnimatedInitialMetrics
        ? {
            valSteps: parseDisplayedMetricValue(document.getElementById("valSteps"), "locale-int"),
            valBodyBattery: parseDisplayedMetricValue(document.getElementById("valBodyBattery"), "int"),
            valSleepScore: parseDisplayedMetricValue(document.getElementById("valSleepScore"), "int"),
            valRHR: parseDisplayedMetricValue(document.getElementById("valRHR"), "int"),
            perfVO2Max: parseDisplayedMetricValue(document.getElementById("perfVO2Max"), "decimal-1"),
            perfFitnessAge: parseDisplayedMetricValue(document.getElementById("perfFitnessAge"), "int"),
            readinessScoreVal: parseDisplayedMetricValue(
                document.getElementById("readinessScoreVal") || document.getElementById("readinessScore"),
                "int"
            )
        }
        : null;
    cancelAllCountUpAnimations();

    // 1. Update Header & Footer Sync Info
    updateSyncStatusDisplay();
    if (dashboardData.generated_at) {
        const footerEl = document.getElementById("footerSyncTime");
        if (footerEl) {
            footerEl.textContent = `Terakhir diperbarui: ${DashboardFormatters.formatDateIndo(dashboardData.generated_at)}, ${DashboardFormatters.formatTime24(dashboardData.generated_at)} WIB`;
        }
    }

    // 2. Compute 5-Pillar Analytics & Render Overview (KPIs, Charts, Heatmap, Activities)
    const activeRecoveryModel = (typeof selectedRecoveryModel !== "undefined" && selectedRecoveryModel === "hybrid")
        ? "hybrid"
        : "whoop_pure";
    latestAnalyticsResult = (typeof GarminAnalyticsEngine !== "undefined" && typeof GarminAnalyticsEngine.analyzeAll === "function")
        ? GarminAnalyticsEngine.analyzeAll(dashboardData, null, { rangeDays: currentRange, recoveryMode: activeRecoveryModel })
        : null;

    const activeDate = getActiveCycleDate();
    const activeMetrics = (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.getMetricsForDate)
        ? GarminAnalyticsEngine.getMetricsForDate(activeDate, dashboardData, latestAnalyticsResult)
        : null;
    const latestDay = (activeMetrics && activeMetrics.day) ? activeMetrics.day : { calendar_date: activeDate };

    renderKPIs(latestDay, dashboardData.daily_history || []);
    renderChartsOverview();
    renderTelemetryHeatmap();
    renderActivities();

    // 3. Render AI Coach Intelligence Tab
    renderAICoachIntelligence();

    // 4. Render Performance & Predictions Tab
    renderPerformanceTab();

    // 5. Render 5-Pillar Command Deck, Sleep Coaching, Health Monitor, Strain/Recovery & Daily Journal
    renderFivePillarsUI();

    // 6. Trigger Dynamic Metric Count-Up Animations (R2)
    triggerMetricCountUpAnimations(dashboardData, prevMetricValues ? { startValues: prevMetricValues } : {});
    hasAnimatedInitialMetrics = true;

    // 7. Refresh Interactive Modules (R1, R2, R3, R4)
    if (activeKpiType) {
        openKpiDrilldown(activeKpiType, false);
    }
    recalculateWhatIfSimulator();
    initRacePaceCalculator();
    setupSpotlightAndTilt();
}

function renderKPIs(latest, history) {
    const targetDate = (latest && latest.calendar_date) ? latest.calendar_date : null;
    const metrics = (typeof GarminAnalyticsEngine !== "undefined" && typeof GarminAnalyticsEngine.getMetricsForDate === "function")
        ? GarminAnalyticsEngine.getMetricsForDate(targetDate, dashboardData || { daily_history: history || [] }, latestAnalyticsResult)
        : null;
    const dayObj = (metrics && metrics.day) ? metrics.day : (latest || {});

    // Steps
    const steps = metrics ? metrics.steps : firstFiniteNumber(dayObj.total_steps);
    const goal = metrics ? metrics.stepGoal : firstFiniteNumber(dayObj.step_goal);
    const stepPct = (steps !== null && goal !== null && goal > 0) ? Math.min(Math.round((steps / goal) * 100), 100) : 0;
    const valStepsEl = document.getElementById("valSteps");
    if (valStepsEl) {
        cancelCountUpAnimation(valStepsEl);
        valStepsEl.textContent = steps !== null ? Math.round(steps).toLocaleString("id-ID") : "-";
    }

    const stepProgressEl = document.getElementById("stepProgress");
    if (stepProgressEl) {
        const isExplicitReducedMotion = typeof document === 'undefined' ||
            !document.documentElement ||
            (document.documentElement.getAttribute && document.documentElement.getAttribute('data-reduced-motion') === 'true');
        const prefersReducedMotion = isExplicitReducedMotion &&
            typeof window !== 'undefined' &&
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const hasRAF = typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function';

        if (prefersReducedMotion || !hasRAF) {
            stepProgressEl.style.width = `${stepPct}%`;
        } else if (hasAnimatedInitialMetrics) {
            stepProgressEl.style.transition = "width 0.8s cubic-bezier(0.16, 1, 0.3, 1)";
            stepProgressEl.style.width = `${stepPct}%`;
        } else {
            stepProgressEl.style.transition = "none";
            stepProgressEl.style.width = "0%";
            void stepProgressEl.offsetWidth;
            stepProgressEl.style.transition = "width 1.2s cubic-bezier(0.16, 1, 0.3, 1)";
            window.requestAnimationFrame(() => {
                stepProgressEl.style.width = `${stepPct}%`;
            });
        }
    }

    const stepSubEl = document.getElementById("stepGoalSubtext");
    if (stepSubEl) {
        stepSubEl.textContent = (goal !== null && goal > 0)
            ? `Target: ${Math.round(goal).toLocaleString("id-ID")} (${stepPct}% tercapai)`
            : "Target: -";
    }

    // Body Battery & Stress (strict date scoping)
    const bb = metrics
        ? firstFiniteNumber(metrics.bodyBatteryLatest, metrics.bodyBatteryMax)
        : firstFiniteNumber(dayObj.body_battery_latest, dayObj.body_battery_max);
    const stress = metrics ? metrics.stressDailyAvg : firstFiniteNumber(dayObj.avg_stress);
    const valBBEl = document.getElementById("valBodyBattery");
    if (valBBEl) {
        cancelCountUpAnimation(valBBEl);
        valBBEl.textContent = bb !== null ? String(Math.round(bb)) : "-";
    }
    const bbSubEl = document.getElementById("bodyBatterySubtext");
    if (bbSubEl) {
        bbSubEl.textContent = stress !== null
            ? `Stres Harian Rata-rata: ${Math.round(stress)} (${stress < 25 ? "Rendah/Pemulihan" : (stress <= 50 ? "Sedang" : "Tinggi")})`
            : "Stres Harian Rata-rata: -";
    }
    const bbBadge = document.getElementById("badgeBodyBattery");
    if (bbBadge) {
        if (bb === null) {
            bbBadge.textContent = "Data Kosong";
            bbBadge.className = "kpi-badge badge-warning";
        } else if (bb >= 50) {
            bbBadge.textContent = "Bertenaga";
            bbBadge.className = "kpi-badge badge-success";
        } else {
            bbBadge.textContent = "Perlu Istirahat";
            bbBadge.className = "kpi-badge badge-warning";
        }
    }

    // Sleep Score & Dynamic Efficiency (strict date scoping + shared getActualSleepSec)
    const score = metrics ? metrics.sleepScore : firstFiniteNumber(dayObj.sleep_score);
    const actualSleepSec = metrics
        ? metrics.actualSleepSec
        : (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.getActualSleepSec ? GarminAnalyticsEngine.getActualSleepSec(dayObj) : null);
    const eff = metrics
        ? metrics.sleepEfficiency
        : (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.computeSleepEfficiency
            ? GarminAnalyticsEngine.computeSleepEfficiency(dayObj)
            : { pct: null, status: "unavailable", label: "Efisiensi Tidak Tersedia" });

    const valSleepEl = document.getElementById("valSleepScore");
    if (valSleepEl) {
        cancelCountUpAnimation(valSleepEl);
        valSleepEl.textContent = score !== null ? String(Math.round(score)) : "-";
    }
    const valSleepDurEl = document.getElementById("valSleepDuration");
    if (valSleepDurEl) {
        valSleepDurEl.textContent = (actualSleepSec !== null && actualSleepSec > 0) ? formatSleepHM(actualSleepSec) : "-";
    }
    const sleepSubEl = document.getElementById("sleepQualitySubtext");
    if (sleepSubEl) {
        if (eff && eff.status === "inconsistent") {
            sleepSubEl.textContent = `Status: ${eff.label}`;
        } else if (score !== null) {
            const qual = (metrics && metrics.sleepQualityQualifier) || dayObj.sleep_quality_qualifier || "Wajar";
            const effText = (eff && eff.pct !== null) ? `${eff.label} (${eff.pct}%)` : (eff ? eff.label : "Efisiensi Tidak Tersedia");
            sleepSubEl.textContent = `Status: ${qual} • ${effText}`;
        } else {
            sleepSubEl.textContent = `Status: Data Tidur Tidak Tersedia • ${eff ? eff.label : "Efisiensi Tidak Tersedia"}`;
        }
    }

    // Heart Rate & SpO2 Harian (explicitly labeled vs SpO2 Tidur in Health Monitor)
    const rhr = metrics ? metrics.rhr : firstFiniteNumber(dayObj.resting_hr);
    const spo2Daily = metrics ? metrics.spo2Daily : firstFiniteNumber(dayObj.avg_spo2);
    const valRHREl = document.getElementById("valRHR");
    if (valRHREl) {
        cancelCountUpAnimation(valRHREl);
        valRHREl.textContent = rhr !== null ? String(Math.round(rhr)) : "-";
    }
    const rhrSubEl = document.getElementById("rhrSubtext");
    if (rhrSubEl) {
        rhrSubEl.textContent = spo2Daily !== null
            ? `SpO2 Harian: ${Math.round(spo2Daily)}% • ${spo2Daily >= 95 ? "Sangat Sehat" : "Pantau Saturasi"}`
            : "SpO2 Harian: -";
    }
    if (dashboardData && dashboardData.performance_metrics && dashboardData.performance_metrics.vo2_max_run) {
        const vo2BadgeEl = document.getElementById("badgeVO2Max");
        if (vo2BadgeEl) vo2BadgeEl.textContent = `VO2 Max ${dashboardData.performance_metrics.vo2_max_run}`;
    }

    // 14-Day Inline KPI Sparklines & 7-Day Deltas (window anchored to targetDate)
    const chronoDesc = Array.isArray(history) ? history : [];
    const anchorIdx = targetDate ? chronoDesc.findIndex(d => d && d.calendar_date === targetDate) : 0;
    const anchoredHistory = anchorIdx >= 0 ? chronoDesc.slice(anchorIdx) : chronoDesc;
    renderKPISparklines(anchoredHistory);
}

function getWindowSliceEndingAt(dailyHistoryDesc, spanDays, anchorDateStr = null) {
    const chrono = (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.sortChronological)
        ? GarminAnalyticsEngine.sortChronological(dailyHistoryDesc || [])
        : [...(dailyHistoryDesc || [])].reverse();
    if (chrono.length === 0) return [];
    let endIdx = chrono.length - 1;
    if (anchorDateStr) {
        const idx = chrono.findIndex(d => d && d.calendar_date === anchorDateStr);
        if (idx >= 0) endIdx = idx;
    }
    const startIdx = Math.max(0, endIdx - Math.max(1, Number(spanDays) || 30) + 1);
    return chrono.slice(startIdx, endIdx + 1);
}

function renderChartsOverview() {
    if (!dashboardData || !dashboardData.daily_history) return;

    const activeDate = getActiveCycleDate();
    const history = getWindowSliceEndingAt(dashboardData.daily_history, currentRange, activeDate);
    const rangeLabel = (history.length > 0 && history[0].calendar_date && history[history.length - 1].calendar_date)
        ? DashboardFormatters.formatDateRangeIndo(history[0].calendar_date, history[history.length - 1].calendar_date)
        : `${currentRange} Hari`;

    const drawerTrendsMeta = document.getElementById("drawerTrendsMeta");
    if (drawerTrendsMeta) drawerTrendsMeta.textContent = `${currentRange} Hari (${rangeLabel})`;
    const drawerCorrMeta = document.getElementById("drawerCorrMeta");
    if (drawerCorrMeta) drawerCorrMeta.textContent = `${currentRange} Hari (${rangeLabel})`;
    const chartRangeSub = document.getElementById("chartRangeSubtitle");
    if (chartRangeSub) chartRangeSub.textContent = `Rentang aktif: ${rangeLabel}`;

    renderStepsChart(history);
    renderBodyBatteryChart(history);
    renderSleepChart(history);
    renderRHRChart(history);
    renderRecoveryCorrelationChart(history);
    renderSleepArchitectureChart(history);

    if (typeof GarminAnalyticsEngine !== "undefined" && typeof GarminAnalyticsEngine.analyzeAll === "function") {
        const activeRecoveryModel = (typeof selectedRecoveryModel !== "undefined" && selectedRecoveryModel === "hybrid")
            ? "hybrid"
            : "whoop_pure";
        latestAnalyticsResult = GarminAnalyticsEngine.analyzeAll(dashboardData, null, {
            rangeDays: currentRange,
            recoveryMode: activeRecoveryModel
        });
        renderSleepCoachingPanel(latestAnalyticsResult);
        renderStrainRecoverySection(latestAnalyticsResult);
    }
}

function isCompactViewport() {
    return typeof window !== "undefined" && typeof window.innerWidth === "number" && window.innerWidth <= 640;
}

function isVeryNarrowViewport() {
    return typeof window !== "undefined" && typeof window.innerWidth === "number" && window.innerWidth <= 480;
}

// Chart.js Custom Options & Warm Sandstone & Alpine Pine Theming
const chartDefaults = {
    color: '#435048',
    font: {
        family: "'Plus Jakarta Sans', sans-serif",
        size: 11
    }
};
if (typeof Chart !== 'undefined' && Chart.defaults) {
    Chart.defaults.color = chartDefaults.color;
    if (Chart.defaults.font) {
        Chart.defaults.font.family = chartDefaults.font.family;
    }
}

const CHART_TOOLTIP_STYLE = {
    backgroundColor: '#19211c',
    borderColor: 'rgba(25, 33, 28, 0.22)',
    borderWidth: 1,
    titleColor: '#faf7f1',
    bodyColor: '#e8e1d3',
    padding: 10,
    cornerRadius: 8
};

function isWhoopDarkTheme() {
    return (
        typeof document !== "undefined" &&
        Boolean(document.documentElement) &&
        typeof document.documentElement.getAttribute === "function" &&
        document.documentElement.getAttribute("data-theme") === "whoop-dark"
    );
}

function getThemePalette() {
    const isDark = isWhoopDarkTheme();
    let cs = null;
    if (
        typeof getComputedStyle === "function" &&
        typeof document !== "undefined" &&
        document.documentElement
    ) {
        try {
            cs = getComputedStyle(document.documentElement);
        } catch (_) {
            cs = null;
        }
    }
    const readVar = (name, fallback) => {
        if (!cs || typeof cs.getPropertyValue !== "function") return fallback;
        const val = cs.getPropertyValue(name);
        return (typeof val === "string" && val.trim()) ? val.trim() : fallback;
    };

    if (isDark) {
        const pine = readVar("--accent-pine", "#22d37c");
        const terracotta = readVar("--accent-terracotta", "#f08050");
        const fjord = readVar("--accent-fjord", "#38a9ea");
        const ochre = readVar("--accent-ochre", "#f2cc26");
        const oxblood = readVar("--accent-oxblood", "#ff6b7c");
        const bronze = readVar("--accent-bronze", "#c4b8a6");
        const textPrimary = readVar("--text-primary", "#f2f6fa");
        const textSecondary = readVar("--text-secondary", "#b9c4d0");
        const textMuted = readVar("--text-muted", "#8b98a6");

        return {
            isDark: true,
            bgCard: readVar("--bg-card", "#1d242d"),
            bgElevated: readVar("--bg-elevated", "#171d24"),
            bgSubtle: readVar("--bg-subtle", "#141920"),
            border: readVar("--border-color", "rgba(235, 241, 245, 0.14)"),
            textPrimary,
            textSecondary,
            textMuted,
            gridColor: "rgba(235, 241, 245, 0.10)",
            zeroLineColor: "rgba(235, 241, 245, 0.28)",
            pointBorderColor: "#0f1318",
            pine,
            pineSoft: "rgba(34, 211, 124, 0.34)",
            pineMid: "rgba(34, 211, 124, 0.60)",
            pineHover: readVar("--btn-pine-hover", "#3ee091"),
            pineFill: "rgba(34, 211, 124, 0.16)",
            terracotta,
            terracottaSoft: "rgba(240, 128, 80, 0.72)",
            terracottaFill: "rgba(240, 128, 80, 0.18)",
            terracottaGradTop: "rgba(240, 128, 80, 0.30)",
            terracottaGradBottom: "rgba(240, 128, 80, 0.02)",
            fjord,
            fjordSoft: "rgba(56, 169, 234, 0.74)",
            fjordFill: "rgba(56, 169, 234, 0.16)",
            ochre,
            oxblood,
            oxbloodSoft: "rgba(255, 107, 124, 0.76)",
            oxbloodGradTop: "rgba(255, 107, 124, 0.28)",
            oxbloodGradBottom: "rgba(255, 107, 124, 0.02)",
            bronze,
            lightSleep: textMuted,
            sleepDeep: readVar("--sleep-deep", fjord),
            sleepRem: readVar("--sleep-rem", pine),
            sleepAwake: readVar("--sleep-awake", oxblood),
            tooltip: {
                backgroundColor: "#12171d",
                borderColor: "rgba(235, 241, 245, 0.22)",
                borderWidth: 1,
                titleColor: "#f2f6fa",
                bodyColor: "#b9c4d0",
                padding: 10,
                cornerRadius: 8
            },
            sportColors: {
                running: "#22d37c",
                cycling: "#f08050",
                strength_training: "#f2cc26",
                walking: "#38a9ea",
                paddelball: "#56b9f2",
                tennis_v2: "#3ee091",
                breathwork: "#c4b8a6",
                fallback: "#8b98a6"
            },
            hrZones: [
                readVar("--hr-z1", "#8b98a6"),
                readVar("--hr-z2", "#22d37c"),
                readVar("--hr-z3", "#38a9ea"),
                readVar("--hr-z4", "#f2cc26"),
                readVar("--hr-z5", "#ff6b7c")
            ]
        };
    }

    const pine = readVar("--accent-pine", "#135e42");
    const terracotta = readVar("--accent-terracotta", "#9e3b18");
    const fjord = readVar("--accent-fjord", "#1a5470");
    const ochre = readVar("--accent-ochre", "#854b07");
    const oxblood = readVar("--accent-oxblood", "#a61f31");
    const bronze = readVar("--accent-bronze", "#574e42");

    return {
        isDark: false,
        bgCard: readVar("--bg-card", "#ffffff"),
        bgElevated: readVar("--bg-elevated", "#faf7f1"),
        bgSubtle: readVar("--bg-subtle", "#ece5d8"),
        border: readVar("--border-color", "#ece5d8"),
        textPrimary: readVar("--text-primary", "#19211c"),
        textSecondary: readVar("--text-secondary", "#435048"),
        textMuted: readVar("--text-muted", "#5c6961"),
        gridColor: "rgba(25, 33, 28, 0.08)",
        zeroLineColor: "rgba(25, 33, 28, 0.22)",
        pointBorderColor: "#ffffff",
        pine,
        pineSoft: "rgba(19, 94, 66, 0.42)",
        pineMid: "rgba(19, 94, 66, 0.45)",
        pineHover: "#135e42",
        pineFill: "rgba(19, 94, 66, 0.12)",
        terracotta,
        terracottaSoft: "rgba(158, 59, 24, 0.72)",
        terracottaFill: "rgba(158, 59, 24, 0.10)",
        terracottaGradTop: "rgba(194, 77, 35, 0.24)",
        terracottaGradBottom: "rgba(194, 77, 35, 0.02)",
        fjord,
        fjordSoft: "rgba(26, 84, 112, 0.72)",
        fjordFill: "rgba(26, 84, 112, 0.12)",
        ochre,
        oxblood,
        oxbloodSoft: "rgba(201, 42, 62, 0.72)",
        oxbloodGradTop: "rgba(201, 42, 62, 0.22)",
        oxbloodGradBottom: "rgba(201, 42, 62, 0.02)",
        bronze,
        lightSleep: "#8c8273",
        sleepDeep: readVar("--sleep-deep", "#1a5470"),
        sleepRem: readVar("--sleep-rem", "#1f7a58"),
        sleepAwake: readVar("--sleep-awake", "#a61f31"),
        tooltip: { ...CHART_TOOLTIP_STYLE },
        sportColors: {
            ...SPORT_COLOR_MAP,
            fallback: "#5c6961"
        },
        hrZones: [
            readVar("--hr-z1", "#7a7165"),
            readVar("--hr-z2", "#1f7a58"),
            readVar("--hr-z3", "#256f91"),
            readVar("--hr-z4", "#b56b0d"),
            readVar("--hr-z5", "#c92a3e")
        ]
    };
}

function svgSafeNum(val) {
    if (val === null || val === undefined || val === "") return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
}

function svgCoord(val, fallback = 0) {
    const n = Number(val);
    return Number.isFinite(n) ? Number(n.toFixed(1)) : fallback;
}

function buildSvgEmptyChart(title, message) {
    const pal = getThemePalette();
    const safeTitle = escapeHtml(title || "Grafik Telemetri");
    const safeMsg = escapeHtml(message || "Belum ada data untuk ditampilkan");
    return `<svg class="offline-svg-chart" viewBox="0 0 560 200" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${safeTitle}">
        <rect x="1" y="1" width="558" height="198" rx="8" fill="${pal.bgElevated}" stroke="${pal.border}" stroke-width="1"/>
        <text x="280" y="90" text-anchor="middle" fill="${pal.textPrimary}" font-size="13" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">${safeTitle}</text>
        <text x="280" y="114" text-anchor="middle" fill="${pal.textMuted}" font-size="11" font-family="Plus Jakarta Sans, sans-serif">${safeMsg}</text>
    </svg>`;
}

function buildOfflineSeriesAxes(w, h, pad, minVal, maxVal, labels, legendItems) {
    const pal = getThemePalette();
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const gridLines = [0, 0.5, 1].map(frac => {
        const y = svgCoord(pad.top + plotH * (1 - frac));
        const val = minVal + (maxVal - minVal) * frac;
        const lbl = Math.abs(val) >= 1000 ? Math.round(val).toLocaleString("id-ID") : (Number.isInteger(val) ? String(val) : val.toFixed(1));
        return `<line x1="${pad.left}" y1="${y}" x2="${pad.left + plotW}" y2="${y}" stroke="${pal.gridColor}" stroke-width="1"/>
                <text x="${pad.left - 6}" y="${svgCoord(y + 3)}" text-anchor="end" fill="${pal.textMuted}" font-size="9.5" font-family="JetBrains Mono, monospace">${escapeHtml(lbl)}</text>`;
    }).join("");

    const xTicks = [];
    if (labels && labels.length > 0) {
        const idxs = labels.length === 1 ? [0] : (labels.length === 2 ? [0, 1] : [0, Math.floor((labels.length - 1) / 2), labels.length - 1]);
        idxs.forEach(idx => {
            const x = labels.length === 1
                ? pad.left + plotW / 2
                : pad.left + (idx / (labels.length - 1)) * plotW;
            const anchor = idx === 0 ? "start" : (idx === labels.length - 1 ? "end" : "middle");
            xTicks.push(`<text x="${svgCoord(x)}" y="${h - 6}" text-anchor="${anchor}" fill="${pal.textMuted}" font-size="9.5" font-family="JetBrains Mono, monospace">${escapeHtml(labels[idx] || "")}</text>`);
        });
    }

    let legendSvg = "";
    if (legendItems && legendItems.length > 0) {
        let curX = pad.left;
        legendSvg = legendItems.map(item => {
            const g = `<g transform="translate(${curX}, 12)">
                <rect x="0" y="-7" width="8" height="8" rx="2" fill="${escapeHtml(item.color)}"/>
                <text x="12" y="0" fill="${pal.textSecondary}" font-size="10" font-weight="600" font-family="Plus Jakarta Sans, sans-serif">${escapeHtml(item.label)}</text>
            </g>`;
            curX += 18 + (String(item.label || "").length * 6.2) + 12;
            return g;
        }).join("");
    }

    return `${legendSvg}${gridLines}${xTicks.join("")}`;
}

function buildStepsOfflineSvg(history) {
    const safeHist = Array.isArray(history) ? history : [];
    if (safeHist.length === 0) return buildSvgEmptyChart("Tren Langkah & Aktivitas Harian", "Belum ada riwayat langkah");
    const pal = getThemePalette();
    const targetColor = pal.isDark ? pal.fjord : "#1a5470";
    const steps = safeHist.map(d => svgSafeNum(d && d.total_steps) ?? 0);
    const goals = safeHist.map(d => svgSafeNum(d && d.step_goal) ?? 4370);
    const maxVal = Math.max(1000, ...steps, ...goals) * 1.08;
    const w = 560, h = 200, pad = { top: 26, right: 16, bottom: 24, left: 46 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const stepSlot = plotW / Math.max(1, safeHist.length);
    const barW = Math.max(2, Math.min(22, stepSlot * 0.68));
    const labels = safeHist.map(d => formatDateLabel(d && d.calendar_date));

    const bars = steps.map((val, i) => {
        const barH = svgCoord(Math.max(0, (val / maxVal) * plotH));
        const x = svgCoord(pad.left + i * stepSlot + (stepSlot - barW) / 2);
        const y = svgCoord(pad.top + plotH - barH);
        const fill = val >= goals[i] ? pal.pine : pal.pineSoft;
        return `<rect x="${x}" y="${y}" width="${svgCoord(barW)}" height="${barH}" rx="2" fill="${fill}"/>`;
    }).join("");

    const goalPts = goals.map((g, i) => {
        const x = svgCoord(pad.left + i * stepSlot + stepSlot / 2);
        const y = svgCoord(pad.top + plotH - (g / maxVal) * plotH);
        return `${x},${y}`;
    }).join(" ");

    const axes = buildOfflineSeriesAxes(w, h, pad, 0, maxVal, labels, [
        { label: "Target Tercapai", color: pal.pine },
        { label: "Di Bawah Target", color: pal.pineSoft },
        { label: "Target", color: targetColor }
    ]);

    return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Tren Langkah Harian">
        <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
        ${axes}
        ${bars}
        ${goalPts ? `<polyline points="${goalPts}" fill="none" stroke="${targetColor}" stroke-width="1.8" stroke-dasharray="4 3"/>` : ""}
    </svg>`;
}

function buildBodyBatteryOfflineSvg(history, mode) {
    const safeHist = Array.isArray(history) ? history : [];
    if (safeHist.length === 0) return buildSvgEmptyChart("Body Battery & Stres", "Belum ada data pemulihan");
    const pal = getThemePalette();
    const w = 560, h = 200, pad = { top: 26, right: 16, bottom: 24, left: 40 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const labels = safeHist.map(d => formatDateLabel(d && d.calendar_date));

    if (mode === "balance") {
        const charged = safeHist.map(d => svgSafeNum(d && d.body_battery_charged));
        const drained = safeHist.map(d => {
            const v = svgSafeNum(d && d.body_battery_drained);
            return v != null ? -Math.abs(v) : null;
        });
        const allVals = [...charged, ...drained].filter(v => v != null);
        if (allVals.length === 0) return buildSvgEmptyChart("Body Battery Balance", "Belum ada data charged/drained");
        const maxAbs = Math.max(20, ...allVals.map(v => Math.abs(v)));
        const zeroY = svgCoord(pad.top + plotH / 2);
        const slot = plotW / Math.max(1, safeHist.length);
        const barW = Math.max(2, Math.min(20, slot * 0.65));

        const bars = safeHist.map((_, i) => {
            const x = svgCoord(pad.left + i * slot + (slot - barW) / 2);
            let out = "";
            if (charged[i] != null) {
                const bh = svgCoord((charged[i] / maxAbs) * (plotH / 2));
                out += `<rect x="${x}" y="${svgCoord(zeroY - bh)}" width="${svgCoord(barW)}" height="${bh}" rx="2" fill="${pal.pine}"/>`;
            }
            if (drained[i] != null) {
                const bh = svgCoord((Math.abs(drained[i]) / maxAbs) * (plotH / 2));
                out += `<rect x="${x}" y="${zeroY}" width="${svgCoord(barW)}" height="${bh}" rx="2" fill="${pal.oxblood}"/>`;
            }
            return out;
        }).join("");

        const axes = buildOfflineSeriesAxes(w, h, pad, -maxAbs, maxAbs, labels, [
            { label: "Charged (+)", color: pal.pine },
            { label: "Drained (-)", color: pal.oxblood }
        ]);
        return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Body Battery Charged vs Drained">
            <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
            ${axes}
            <line x1="${pad.left}" y1="${zeroY}" x2="${pad.left + plotW}" y2="${zeroY}" stroke="${pal.zeroLineColor}" stroke-width="1"/>
            ${bars}
        </svg>`;
    }

    const bbPts = [];
    const stressPts = [];
    safeHist.forEach((d, i) => {
        const x = safeHist.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (safeHist.length - 1)) * plotW;
        const bb = svgSafeNum(d && d.body_battery_max);
        const st = svgSafeNum(d && d.avg_stress);
        if (bb != null) bbPts.push({ x: svgCoord(x), y: svgCoord(pad.top + plotH - (Math.max(0, Math.min(100, bb)) / 100) * plotH) });
        if (st != null) stressPts.push({ x: svgCoord(x), y: svgCoord(pad.top + plotH - (Math.max(0, Math.min(100, st)) / 100) * plotH) });
    });
    if (bbPts.length === 0 && stressPts.length === 0) return buildSvgEmptyChart("Body Battery & Stres", "Belum ada data Body Battery");

    const axes = buildOfflineSeriesAxes(w, h, pad, 0, 100, labels, [
        { label: "Body Battery", color: pal.terracotta },
        { label: "Stres", color: pal.oxblood }
    ]);
    const bbPoly = bbPts.map(p => `${p.x},${p.y}`).join(" ");
    const bbArea = bbPts.length >= 2 ? `${bbPts[0].x},${pad.top + plotH} ${bbPoly} ${bbPts[bbPts.length - 1].x},${pad.top + plotH}` : "";
    const stressPoly = stressPts.map(p => `${p.x},${p.y}`).join(" ");

    return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Body Battery Peak dan Stres Harian">
        <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
        ${axes}
        ${bbArea ? `<polygon points="${bbArea}" fill="${pal.terracottaFill}"/>` : ""}
        ${bbPts.length >= 2 ? `<polyline points="${bbPoly}" fill="none" stroke="${pal.terracotta}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
        ${bbPts.map(p => `<circle cx="${p.x}" cy="${p.y}" r="2.2" fill="${pal.terracotta}"/>`).join("")}
        ${stressPts.length >= 2 ? `<polyline points="${stressPoly}" fill="none" stroke="${pal.oxblood}" stroke-width="1.8" stroke-dasharray="4 3"/>` : ""}
    </svg>`;
}

function buildSleepOfflineSvg(history) {
    const safeHist = Array.isArray(history) ? history : [];
    if (safeHist.length === 0) return buildSvgEmptyChart("Kualitas & Durasi Tidur", "Belum ada data tidur");
    const pal = getThemePalette();
    const w = 560, h = 200, pad = { top: 26, right: 16, bottom: 24, left: 40 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const slot = plotW / Math.max(1, safeHist.length);
    const barW = Math.max(2, Math.min(20, slot * 0.65));
    const labels = safeHist.map(d => formatDateLabel(d && d.calendar_date));

    let hasAny = false;
    const bars = safeHist.map((d, i) => {
        const sc = svgSafeNum(d && d.sleep_score);
        if (sc == null) return "";
        hasAny = true;
        const clamped = Math.max(0, Math.min(100, sc));
        const bh = svgCoord((clamped / 100) * plotH);
        const x = svgCoord(pad.left + i * slot + (slot - barW) / 2);
        const y = svgCoord(pad.top + plotH - bh);
        return `<rect x="${x}" y="${y}" width="${svgCoord(barW)}" height="${bh}" rx="2" fill="${pal.fjordSoft}"/>`;
    }).join("");

    const durPts = [];
    safeHist.forEach((d, i) => {
        const rawSec = (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.getActualSleepSec)
            ? GarminAnalyticsEngine.getActualSleepSec(d)
            : (d && (d.total_sleep_sec != null ? d.total_sleep_sec : d.sleeping_seconds));
        const sec = svgSafeNum(rawSec);
        if (sec != null && sec > 0) {
            hasAny = true;
            const hrs = Math.max(0, Math.min(12, sec / 3600));
            const x = svgCoord(pad.left + i * slot + slot / 2);
            const y = svgCoord(pad.top + plotH - (hrs / 12) * plotH);
            durPts.push({ x, y });
        }
    });

    if (!hasAny) return buildSvgEmptyChart("Kualitas & Durasi Tidur", "Menunggu data tidur malam");
    const axes = buildOfflineSeriesAxes(w, h, pad, 0, 100, labels, [
        { label: "Skor Tidur", color: pal.fjord },
        { label: "Durasi (Jam)", color: pal.terracotta }
    ]);
    const durPoly = durPts.map(p => `${p.x},${p.y}`).join(" ");
    return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Kualitas dan Durasi Tidur">
        <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
        ${axes}
        ${bars}
        ${durPts.length >= 2 ? `<polyline points="${durPoly}" fill="none" stroke="${pal.terracotta}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
        ${durPts.map(p => `<circle cx="${p.x}" cy="${p.y}" r="2.2" fill="${pal.terracotta}"/>`).join("")}
    </svg>`;
}

function buildRhrOfflineSvg(history) {
    const safeHist = Array.isArray(history) ? history : [];
    const valid = [];
    safeHist.forEach((d, i) => {
        const rhr = svgSafeNum(d && d.resting_hr);
        if (rhr != null && rhr > 0) valid.push({ idx: i, val: rhr });
    });
    if (valid.length === 0) return buildSvgEmptyChart("Resting Heart Rate (RHR)", "Belum ada data RHR");

    const pal = getThemePalette();
    const rhrAreaFill = pal.isDark ? "rgba(255,107,124,0.14)" : "rgba(166,31,49,0.10)";
    const w = 560, h = 200, pad = { top: 26, right: 16, bottom: 24, left: 40 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const labels = safeHist.map(d => formatDateLabel(d && d.calendar_date));

    const minRaw = Math.min(...valid.map(v => v.val));
    const maxRaw = Math.max(...valid.map(v => v.val));
    let minVal = Math.min(45, Math.floor(minRaw - 2));
    let maxVal = Math.max(65, Math.ceil(maxRaw + 2));
    if (minVal === maxVal) { minVal -= 5; maxVal += 5; }

    const pts = valid.map(item => {
        const x = safeHist.length <= 1 ? pad.left + plotW / 2 : pad.left + (item.idx / (safeHist.length - 1)) * plotW;
        const y = pad.top + plotH - ((item.val - minVal) / (maxVal - minVal)) * plotH;
        return { x: svgCoord(x), y: svgCoord(y) };
    });
    const poly = pts.map(p => `${p.x},${p.y}`).join(" ");
    const area = pts.length >= 2 ? `${pts[0].x},${pad.top + plotH} ${poly} ${pts[pts.length - 1].x},${pad.top + plotH}` : "";
    const axes = buildOfflineSeriesAxes(w, h, pad, minVal, maxVal, labels, [
        { label: "Resting HR (BPM)", color: pal.oxblood }
    ]);

    return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Resting Heart Rate">
        <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
        ${axes}
        ${area ? `<polygon points="${area}" fill="${rhrAreaFill}"/>` : ""}
        ${pts.length >= 2 ? `<polyline points="${poly}" fill="none" stroke="${pal.oxblood}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
        ${pts.map(p => `<circle cx="${p.x}" cy="${p.y}" r="2.5" fill="${pal.oxblood}"/>`).join("")}
    </svg>`;
}

function buildCorrelationOfflineSvg(history, sleepMode) {
    const safeHist = Array.isArray(history) ? history : [];
    if (safeHist.length === 0) return buildSvgEmptyChart("Matriks Korelasi Pemulihan", "Belum ada data korelasi");
    const pal = getThemePalette();
    const sleepBarFill = pal.isDark ? "rgba(56,169,234,0.68)" : "rgba(26,84,112,0.65)";
    const w = 560, h = 200, pad = { top: 26, right: 16, bottom: 24, left: 40 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const slot = plotW / Math.max(1, safeHist.length);
    const barW = Math.max(2, Math.min(18, slot * 0.6));
    const labels = safeHist.map(d => formatDateLabel(d && d.calendar_date));
    const isDur = sleepMode === "duration";

    let hasAny = false;
    const bars = safeHist.map((d, i) => {
        if (!d) return "";
        let norm = null;
        if (isDur) {
            const rawSec = (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.getActualSleepSec)
                ? GarminAnalyticsEngine.getActualSleepSec(d)
                : (d.total_sleep_sec != null ? d.total_sleep_sec : d.sleeping_seconds);
            const sec = svgSafeNum(rawSec);
            if (sec != null && sec > 0) norm = Math.max(0, Math.min(100, ((sec / 3600) / 12) * 100));
        } else {
            const sc = svgSafeNum(d.sleep_score);
            if (sc != null) norm = Math.max(0, Math.min(100, sc));
        }
        if (norm == null) return "";
        hasAny = true;
        const bh = svgCoord((norm / 100) * plotH);
        const x = svgCoord(pad.left + i * slot + (slot - barW) / 2);
        const y = svgCoord(pad.top + plotH - bh);
        return `<rect x="${x}" y="${y}" width="${svgCoord(barW)}" height="${bh}" rx="2" fill="${sleepBarFill}"/>`;
    }).join("");

    const bbPts = [];
    const rhrPts = [];
    safeHist.forEach((d, i) => {
        if (!d) return;
        const x = svgCoord(pad.left + i * slot + slot / 2);
        const bb = svgSafeNum(d.body_battery_max);
        const rhr = svgSafeNum(d.resting_hr);
        if (bb != null) {
            hasAny = true;
            bbPts.push(`${x},${svgCoord(pad.top + plotH - (Math.max(0, Math.min(100, bb)) / 100) * plotH)}`);
        }
        if (rhr != null) {
            hasAny = true;
            const normRhr = Math.max(0, Math.min(100, ((rhr - 40) / 30) * 100));
            rhrPts.push(`${x},${svgCoord(pad.top + plotH - (normRhr / 100) * plotH)}`);
        }
    });

    if (!hasAny) return buildSvgEmptyChart("Matriks Korelasi Pemulihan", "Menunggu data tidur & Body Battery");
    const axes = buildOfflineSeriesAxes(w, h, pad, 0, 100, labels, [
        { label: isDur ? "Durasi Tidur" : "Skor Tidur", color: pal.fjord },
        { label: "Body Battery", color: pal.terracotta },
        { label: "RHR", color: pal.oxblood }
    ]);

    return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Korelasi Pemulihan">
        <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
        ${axes}
        ${bars}
        ${bbPts.length >= 2 ? `<polyline points="${bbPts.join(" ")}" fill="none" stroke="${pal.terracotta}" stroke-width="2"/>` : ""}
        ${rhrPts.length >= 2 ? `<polyline points="${rhrPts.join(" ")}" fill="none" stroke="${pal.oxblood}" stroke-width="1.8" stroke-dasharray="4 3"/>` : ""}
    </svg>`;
}

function buildSleepArchOfflineSvg(history) {
    const safeHist = Array.isArray(history) ? history : [];
    const totals = safeHist.map(d => {
        if (!d) return 0;
        const deep = Math.max(0, svgSafeNum(d.deep_sleep_sec) ?? 0);
        const rem = Math.max(0, svgSafeNum(d.rem_sleep_sec) ?? 0);
        const light = Math.max(0, svgSafeNum(d.light_sleep_sec) ?? 0);
        const awake = Math.max(0, svgSafeNum(d.awake_sec) ?? 0);
        return (deep + rem + light + awake) / 3600;
    });
    const maxHrs = Math.max(0, ...totals);
    if (safeHist.length === 0 || maxHrs <= 0) {
        return buildSvgEmptyChart("Arsitektur Fase Tidur", "Belum ada data fase tidur");
    }

    const pal = getThemePalette();
    const w = 560, h = 200, pad = { top: 26, right: 16, bottom: 24, left: 40 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const slot = plotW / Math.max(1, safeHist.length);
    const barW = Math.max(2, Math.min(22, slot * 0.68));
    const scaleMax = Math.max(4, Math.ceil(maxHrs));
    const labels = safeHist.map(d => formatDateLabel(d && d.calendar_date));

    const stackBars = safeHist.map((d, i) => {
        if (!d) return "";
        const segs = [
            { hrs: Math.max(0, (svgSafeNum(d.deep_sleep_sec) ?? 0) / 3600), color: pal.sleepDeep },
            { hrs: Math.max(0, (svgSafeNum(d.rem_sleep_sec) ?? 0) / 3600), color: pal.sleepRem },
            { hrs: Math.max(0, (svgSafeNum(d.light_sleep_sec) ?? 0) / 3600), color: pal.lightSleep },
            { hrs: Math.max(0, (svgSafeNum(d.awake_sec) ?? 0) / 3600), color: pal.sleepAwake }
        ];
        let curY = pad.top + plotH;
        const x = svgCoord(pad.left + i * slot + (slot - barW) / 2);
        return segs.map(s => {
            if (s.hrs <= 0) return "";
            const sh = svgCoord((s.hrs / scaleMax) * plotH);
            curY = svgCoord(curY - sh);
            return `<rect x="${x}" y="${curY}" width="${svgCoord(barW)}" height="${sh}" fill="${s.color}"/>`;
        }).join("");
    }).join("");

    const axes = buildOfflineSeriesAxes(w, h, pad, 0, scaleMax, labels, [
        { label: "Deep", color: pal.sleepDeep },
        { label: "REM", color: pal.sleepRem },
        { label: "Light", color: pal.lightSleep },
        { label: "Awake", color: pal.sleepAwake }
    ]);

    return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Arsitektur Fase Tidur">
        <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
        ${axes}
        ${stackBars}
    </svg>`;
}

function buildTrainingLoadScatterOfflineSvg(activities) {
    const acts = Array.isArray(activities) ? activities : [];
    const pal = getThemePalette();
    const pts = [];
    acts.forEach(a => {
        if (!a) return;
        const ae = svgSafeNum(a.aerobic_training_effect);
        const an = svgSafeNum(a.anaerobic_training_effect);
        if (ae == null && an == null) return;
        pts.push({
            x: Math.max(0, Math.min(5, ae ?? 0)),
            y: Math.max(0, Math.min(5, an ?? 0)),
            color: pal.sportColors[a.activity_type] || pal.textMuted,
            name: a.activity_name || (ACTIVITY_TYPE_LABELS[a.activity_type] || a.activity_type || "Latihan")
        });
    });

    if (pts.length === 0) {
        return buildSvgEmptyChart("Aerobic vs Anaerobic Training Effect", "Belum ada data Training Effect");
    }

    const w = 560, h = 200, pad = { top: 24, right: 18, bottom: 28, left: 42 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    const grid = [0, 1, 2, 3, 4, 5].map(v => {
        const y = svgCoord(pad.top + plotH - (v / 5) * plotH);
        const x = svgCoord(pad.left + (v / 5) * plotW);
        return `<line x1="${pad.left}" y1="${y}" x2="${pad.left + plotW}" y2="${y}" stroke="${pal.gridColor}" stroke-width="1"/>
                <line x1="${x}" y1="${pad.top}" x2="${x}" y2="${pad.top + plotH}" stroke="${pal.gridColor}" stroke-width="1"/>
                <text x="${pad.left - 8}" y="${svgCoord(y + 3)}" text-anchor="end" fill="${pal.textMuted}" font-size="9.5" font-family="JetBrains Mono, monospace">${v}</text>
                <text x="${x}" y="${h - 10}" text-anchor="middle" fill="${pal.textMuted}" font-size="9.5" font-family="JetBrains Mono, monospace">${v}</text>`;
    }).join("");

    const circles = pts.map(p => {
        const cx = svgCoord(pad.left + (p.x / 5) * plotW);
        const cy = svgCoord(pad.top + plotH - (p.y / 5) * plotH);
        return `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${escapeHtml(p.color)}" fill-opacity="0.85" stroke="${pal.pointBorderColor}" stroke-width="1"><title>${escapeHtml(p.name)} (${p.x.toFixed(1)} / ${p.y.toFixed(1)})</title></circle>`;
    }).join("");

    return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Aerobic vs Anaerobic Training Effect Matrix">
        <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
        <text x="${pad.left}" y="14" fill="${pal.textSecondary}" font-size="10" font-weight="600" font-family="Plus Jakarta Sans, sans-serif">Aerobic (X) vs Anaerobic Training Effect (Y)</text>
        ${grid}
        ${circles}
    </svg>`;
}

function showChartOfflineFallback(canvas, svgOrMessage) {
    if (!canvas) return;
    const parent = canvas.parentNode;
    if (parent && typeof parent.querySelector === 'function') {
        let fallback = parent.querySelector('.chart-offline-fallback');
        if (!fallback && typeof document !== 'undefined' && typeof document.createElement === 'function') {
            fallback = document.createElement('div');
            fallback.className = 'chart-offline-fallback';
            if (typeof parent.appendChild === 'function') {
                parent.appendChild(fallback);
            }
        }
        if (fallback) {
            if (typeof svgOrMessage === 'string' && svgOrMessage.trim().startsWith('<svg')) {
                fallback.innerHTML = svgOrMessage;
            } else {
                const msg = svgOrMessage || 'Grafik tidak tersedia pada mode offline (Chart.js belum dimuat).';
                fallback.innerHTML = `<div class="chart-offline-fallback-msg">${escapeHtml(msg)}</div>`;
            }
            if (fallback.style) fallback.style.display = 'flex';
        }
    }
    if (canvas.style) canvas.style.display = 'none';
}

function hideChartOfflineFallback(canvas) {
    if (!canvas) return;
    if (canvas.style) canvas.style.display = '';
    const parent = canvas.parentNode;
    if (parent && typeof parent.querySelector === 'function') {
        const fallback = parent.querySelector('.chart-offline-fallback');
        if (fallback && fallback.style) {
            fallback.style.display = 'none';
        }
    }
}

function createVerticalGradient(ctx, canvas, topColor, bottomColor, fallbackColor) {
    if (ctx && typeof ctx.createLinearGradient === 'function') {
        const height = (canvas && (canvas.clientHeight || canvas.height)) || 260;
        const grad = ctx.createLinearGradient(0, 0, 0, height);
        grad.addColorStop(0, topColor);
        grad.addColorStop(1, bottomColor);
        return grad;
    }
    return fallbackColor;
}

function renderStepsChart(history) {
    const canvas = document.getElementById("stepsChart");
    if (!canvas) return;
    if (typeof Chart === 'undefined') {
        if (stepsChart) { stepsChart.destroy(); stepsChart = null; }
        showChartOfflineFallback(canvas, buildStepsOfflineSvg(history));
        return;
    }
    hideChartOfflineFallback(canvas);
    const pal = getThemePalette();
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext("2d") : canvas;
    const labels = history.map(d => formatDateLabel(d.calendar_date));
    const stepsData = history.map(d => d.total_steps != null ? Number(d.total_steps) : 0);
    const goalData = history.map(d => d.step_goal != null ? Number(d.step_goal) : 4370);
    const calorieData = history.map(d => d.active_calories != null ? Number(d.active_calories) : 0);
    const stepBarColors = stepsData.map((s, idx) => s >= goalData[idx] ? pal.pine : pal.pineSoft);

    const compact = isCompactViewport();
    const xTicks = compact
        ? { maxTicksLimit: 6, maxRotation: 0, autoSkip: true, font: { size: 10 }, color: pal.textSecondary }
        : { color: pal.textSecondary };
    const yTicks = compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary };
    const legendLabels = compact
        ? { boxWidth: 10, font: { size: 10 }, color: pal.textSecondary }
        : { boxWidth: 12, font: { size: 11 }, color: pal.textSecondary };

    if (stepsChart) stepsChart.destroy();

    stepsChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Langkah Harian',
                    data: stepsData,
                    backgroundColor: stepBarColors,
                    hoverBackgroundColor: pal.pineHover,
                    borderRadius: 6,
                    yAxisID: 'y',
                    order: 2
                },
                {
                    label: 'Target Langkah',
                    data: goalData,
                    type: 'line',
                    borderColor: pal.isDark ? pal.fjord : '#256f91',
                    borderWidth: 2,
                    borderDash: [5, 5],
                    pointRadius: 0,
                    fill: false,
                    yAxisID: 'y',
                    order: 1
                },
                {
                    label: 'Kalori Aktif (kcal)',
                    data: calorieData,
                    type: 'line',
                    borderColor: pal.isDark ? pal.ochre : '#b56b0d',
                    borderWidth: 2,
                    pointRadius: 2,
                    yAxisID: 'y1',
                    order: 3
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { position: 'top', labels: legendLabels },
                tooltip: { ...pal.tooltip }
            },
            scales: {
                x: { grid: { display: false }, ticks: xTicks },
                y: { type: 'linear', display: true, position: 'left', grid: { color: pal.gridColor }, ticks: yTicks },
                y1: { type: 'linear', display: true, position: 'right', grid: { drawOnChartArea: false }, ticks: yTicks }
            }
        }
    });
}

function renderBodyBatteryChart(history) {
    const canvas = document.getElementById("bodyBatteryChart");
    if (!canvas) return;
    if (typeof Chart === 'undefined') {
        if (bodyBatteryChart) { bodyBatteryChart.destroy(); bodyBatteryChart = null; }
        showChartOfflineFallback(canvas, buildBodyBatteryOfflineSvg(history, bodyBatteryMode));
        return;
    }
    hideChartOfflineFallback(canvas);
    const pal = getThemePalette();
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext("2d") : canvas;
    const labels = history.map(d => formatDateLabel(d.calendar_date));
    const compact = isCompactViewport();
    const xTicks = compact
        ? { maxTicksLimit: 6, maxRotation: 0, autoSkip: true, font: { size: 10 }, color: pal.textSecondary }
        : { color: pal.textSecondary };
    const yTicks = compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary };
    const legendLabels = compact
        ? { boxWidth: 10, font: { size: 10 }, color: pal.textSecondary }
        : { boxWidth: 12, color: pal.textSecondary };

    if (bodyBatteryChart) bodyBatteryChart.destroy();

    if (bodyBatteryMode === 'balance') {
        const chargedData = history.map(d => d.body_battery_charged != null ? Number(d.body_battery_charged) : null);
        const drainedData = history.map(d => d.body_battery_drained != null ? -Math.abs(Number(d.body_battery_drained)) : null);
        const netData = history.map((d, idx) => (chargedData[idx] == null && drainedData[idx] == null)
            ? null
            : (chargedData[idx] || 0) + (drainedData[idx] || 0));

        bodyBatteryChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Charged (+)',
                        data: chargedData,
                        backgroundColor: pal.isDark ? 'rgba(34, 211, 124, 0.78)' : 'rgba(31, 122, 88, 0.78)',
                        hoverBackgroundColor: pal.pine,
                        borderRadius: 4,
                        order: 2
                    },
                    {
                        label: 'Drained (-)',
                        data: drainedData,
                        backgroundColor: pal.oxbloodSoft,
                        hoverBackgroundColor: pal.oxblood,
                        borderRadius: 4,
                        order: 3
                    },
                    {
                        label: 'Net Balance',
                        data: netData,
                        type: 'line',
                        borderColor: pal.fjord,
                        backgroundColor: pal.fjord,
                        borderWidth: 2,
                        tension: 0.3,
                        pointRadius: 2.5,
                        fill: false,
                        spanGaps: true,
                        order: 1
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { position: 'top', labels: legendLabels },
                    tooltip: { ...pal.tooltip }
                },
                scales: {
                    x: { stacked: true, grid: { display: false }, ticks: xTicks },
                    y: { stacked: true, grid: { color: pal.gridColor }, ticks: yTicks }
                }
            }
        });
        return;
    }

    const bbMaxData = history.map(d => d.body_battery_max != null ? Number(d.body_battery_max) : null);
    const stressData = history.map(d => d.avg_stress != null ? Number(d.avg_stress) : null);
    const bbFill = createVerticalGradient(
        ctx,
        canvas,
        pal.terracottaGradTop,
        pal.terracottaGradBottom,
        pal.terracottaFill
    );

    bodyBatteryChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Body Battery (Peak Pagi)',
                    data: bbMaxData,
                    borderColor: pal.terracotta,
                    backgroundColor: bbFill,
                    fill: true,
                    tension: 0.35,
                    borderWidth: 2,
                    pointRadius: 3,
                    spanGaps: true
                },
                {
                    label: 'Tingkat Stres Harian',
                    data: stressData,
                    borderColor: pal.oxblood,
                    borderDash: [4, 4],
                    fill: false,
                    tension: 0.35,
                    borderWidth: 2,
                    pointRadius: 2,
                    spanGaps: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { position: 'top', labels: legendLabels },
                tooltip: { ...pal.tooltip }
            },
            scales: {
                x: { grid: { display: false }, ticks: xTicks },
                y: { min: 0, max: 100, grid: { color: pal.gridColor }, ticks: yTicks }
            }
        }
    });
}

function renderSleepChart(history) {
    const canvas = document.getElementById("sleepChart");
    if (!canvas) return;
    if (typeof Chart === 'undefined') {
        if (sleepChart) { sleepChart.destroy(); sleepChart = null; }
        showChartOfflineFallback(canvas, buildSleepOfflineSvg(history));
        return;
    }
    hideChartOfflineFallback(canvas);
    const pal = getThemePalette();
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext("2d") : canvas;
    const labels = history.map(d => formatDateLabel(d.calendar_date));
    const scores = history.map(d => d.sleep_score != null ? Number(d.sleep_score) : null);
    const durations = history.map(d => {
        const sec = (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.getActualSleepSec)
            ? GarminAnalyticsEngine.getActualSleepSec(d)
            : (d.total_sleep_sec != null ? Number(d.total_sleep_sec) : (d.sleeping_seconds != null ? Number(d.sleeping_seconds) : null));
        return (sec != null && sec > 0) ? Number((sec / 3600).toFixed(1)) : null;
    });
    const compact = isCompactViewport();
    const xTicks = compact
        ? { maxTicksLimit: 6, maxRotation: 0, autoSkip: true, font: { size: 10 }, color: pal.textSecondary }
        : { color: pal.textSecondary };
    const yTicks = compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary };
    const legendLabels = compact
        ? { boxWidth: 10, font: { size: 10 }, color: pal.textSecondary }
        : { boxWidth: 12, color: pal.textSecondary };

    if (sleepChart) sleepChart.destroy();

    sleepChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Skor Tidur (0-100)',
                    data: scores,
                    backgroundColor: pal.fjordSoft,
                    hoverBackgroundColor: pal.fjord,
                    borderRadius: 6,
                    yAxisID: 'y'
                },
                {
                    label: 'Durasi Tidur (Jam)',
                    data: durations,
                    type: 'line',
                    borderColor: pal.isDark ? pal.terracotta : '#c24d23',
                    borderWidth: 2,
                    pointRadius: 3,
                    spanGaps: true,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { position: 'top', labels: legendLabels },
                tooltip: { ...pal.tooltip }
            },
            scales: {
                x: { grid: { display: false }, ticks: xTicks },
                y: { min: 0, max: 100, position: 'left', grid: { color: pal.gridColor }, ticks: yTicks },
                y1: { min: 0, max: 12, position: 'right', grid: { drawOnChartArea: false }, ticks: yTicks }
            }
        }
    });
}

function renderRHRChart(history) {
    const canvas = document.getElementById("rhrChart");
    if (!canvas) return;
    if (typeof Chart === 'undefined') {
        if (rhrChart) { rhrChart.destroy(); rhrChart = null; }
        showChartOfflineFallback(canvas, buildRhrOfflineSvg(history));
        return;
    }
    hideChartOfflineFallback(canvas);
    const pal = getThemePalette();
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext("2d") : canvas;
    const labels = history.map(d => formatDateLabel(d.calendar_date));
    const rhrData = history.map(d => d.resting_hr != null ? Number(d.resting_hr) : null);
    const rhrFill = createVerticalGradient(
        ctx,
        canvas,
        pal.oxbloodGradTop,
        pal.oxbloodGradBottom,
        pal.isDark ? 'rgba(255, 107, 124, 0.12)' : 'rgba(201, 42, 62, 0.10)'
    );
    const compact = isCompactViewport();
    const xTicks = compact
        ? { maxTicksLimit: 6, maxRotation: 0, autoSkip: true, font: { size: 10 }, color: pal.textSecondary }
        : { color: pal.textSecondary };
    const yTicks = compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary };
    const legendLabels = compact
        ? { boxWidth: 10, font: { size: 10 }, color: pal.textSecondary }
        : { boxWidth: 12, color: pal.textSecondary };

    if (rhrChart) rhrChart.destroy();

    rhrChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Resting Heart Rate (BPM)',
                    data: rhrData,
                    borderColor: pal.oxblood,
                    backgroundColor: rhrFill,
                    fill: true,
                    tension: 0.35,
                    borderWidth: 2.5,
                    pointRadius: 3,
                    spanGaps: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'top', labels: legendLabels },
                tooltip: { ...pal.tooltip }
            },
            scales: {
                x: { grid: { display: false }, ticks: xTicks },
                y: { suggestedMin: 45, suggestedMax: 65, grid: { color: pal.gridColor }, ticks: yTicks }
            }
        }
    });
}

// =====================================================================
// RECOVERY CORRELATION ANALYTICS CONTROLLER (Milestone 2)
// =====================================================================

function setupRecoveryCorrelation() {
    const toggleContainer = document.getElementById("corrMetricToggle");
    if (!toggleContainer) return;

    const toggleButtons = toggleContainer.querySelectorAll(".toggle-pill");
    toggleButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            toggleButtons.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            correlationSleepMode = btn.dataset.metric || "score";
            window.correlationSleepMetric = correlationSleepMode;

            if (dashboardData && dashboardData.daily_history) {
                const activeDate = getActiveCycleDate();
                const history = getWindowSliceEndingAt(dashboardData.daily_history, currentRange, activeDate);
                renderRecoveryCorrelationChart(history);
            }
        });
    });
}

function calculatePearsonCorrelation(x, y) {
    if (!x || !y || x.length !== y.length || x.length <= 2) return 0.0;
    const n = x.length;
    let sumX = 0, sumY = 0;
    for (let i = 0; i < n; i++) {
        sumX += x[i];
        sumY += y[i];
    }
    const meanX = sumX / n;
    const meanY = sumY / n;

    let num = 0, denX = 0, denY = 0;
    for (let i = 0; i < n; i++) {
        const dx = x[i] - meanX;
        const dy = y[i] - meanY;
        num += dx * dy;
        denX += dx * dx;
        denY += dy * dy;
    }
    if (denX <= 0 || denY <= 0) return 0.0;
    const r = num / (Math.sqrt(denX) * Math.sqrt(denY));
    return isNaN(r) ? 0.0 : Math.max(-1.0, Math.min(1.0, r));
}

function renderRecoveryCorrelationChart(history) {
    const canvas = document.getElementById("recoveryCorrelationChart");
    if (!canvas) return;
    if (typeof Chart === 'undefined') {
        if (recoveryCorrelationChart) { recoveryCorrelationChart.destroy(); recoveryCorrelationChart = null; }
        showChartOfflineFallback(canvas, buildCorrelationOfflineSvg(history, correlationSleepMode));
        updateRecoveryInsightCard(history);
        return;
    }
    hideChartOfflineFallback(canvas);
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext("2d") : canvas;

    const labels = history.map(d => formatDateLabel(d.calendar_date));

    const isDurationMode = correlationSleepMode === "duration";
    const sleepLabel = isDurationMode ? "Durasi Tidur (Jam)" : "Skor Tidur (0–100)";

    // Sleep dataset (score 0-100 or actual duration hours)
    const sleepData = history.map(d => {
        if (d.sleep_score === null || d.sleep_score === undefined) return null;
        if (isDurationMode) {
            const sec = (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.getActualSleepSec)
                ? GarminAnalyticsEngine.getActualSleepSec(d)
                : (d.total_sleep_sec || d.sleeping_seconds || 0);
            return sec > 0 ? Number((sec / 3600).toFixed(1)) : null;
        }
        return d.sleep_score;
    });

    // Morning Body Battery peak dataset (0-100)
    const bodyBatteryData = history.map(d => {
        return (d.body_battery_max !== null && d.body_battery_max !== undefined) ? d.body_battery_max : null;
    });

    // Resting Heart Rate dataset (bpm)
    const rhrData = history.map(d => {
        return (d.resting_hr !== null && d.resting_hr !== undefined) ? d.resting_hr : null;
    });

    if (recoveryCorrelationChart) {
        recoveryCorrelationChart.destroy();
    }

    const pal = getThemePalette();
    const compact = isCompactViewport();
    const veryNarrow = isVeryNarrowViewport();
    const scales = {
        x: {
            grid: {
                color: pal.gridColor
            },
            ticks: compact
                ? { maxRotation: 0, minRotation: 0, autoSkip: true, maxTicksLimit: 6, font: { size: 10 }, color: pal.textSecondary }
                : { maxRotation: 45, minRotation: 0, autoSkip: true, maxTicksLimit: 15, color: pal.textSecondary }
        },
        y: {
            type: 'linear',
            position: 'left',
            min: 0,
            max: 100,
            title: {
                display: !veryNarrow,
                text: isDurationMode ? 'Body Battery Puncak (0–100)' : 'Skor Tidur & Body Battery (0–100)',
                color: pal.textSecondary
            },
            ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
            grid: {
                color: pal.gridColor
            }
        },
        y1: {
            type: 'linear',
            position: 'right',
            min: 40,
            max: 70,
            title: {
                display: !veryNarrow,
                text: 'Resting HR (BPM)',
                color: pal.oxblood
            },
            ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
            grid: {
                drawOnChartArea: false
            }
        }
    };

    if (isDurationMode) {
        scales.y2 = {
            type: 'linear',
            position: 'left',
            min: 0,
            max: 12,
            title: {
                display: !veryNarrow,
                text: 'Durasi Tidur (Jam)',
                color: pal.fjord
            },
            ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
            grid: {
                drawOnChartArea: false
            }
        };
    }

    const datasets = [
        {
            label: sleepLabel,
            data: sleepData,
            type: 'bar',
            backgroundColor: pal.fjordSoft,
            hoverBackgroundColor: pal.fjord,
            borderRadius: 4,
            yAxisID: isDurationMode ? 'y2' : 'y',
            order: 3
        },
        {
            label: 'Morning Body Battery Peak',
            data: bodyBatteryData,
            type: 'line',
            borderColor: pal.terracotta,
            backgroundColor: pal.terracottaFill,
            borderWidth: 2.5,
            tension: 0.35,
            pointRadius: 3,
            pointHoverRadius: 5,
            pointBackgroundColor: pal.terracotta,
            fill: false,
            spanGaps: true,
            yAxisID: 'y',
            order: 2
        },
        {
            label: 'Resting Heart Rate (RHR)',
            data: rhrData,
            type: 'line',
            borderColor: pal.oxblood,
            borderWidth: 2,
            borderDash: [4, 4],
            pointRadius: 2.5,
            pointHoverRadius: 4.5,
            pointBackgroundColor: pal.oxblood,
            fill: false,
            spanGaps: true,
            yAxisID: 'y1',
            order: 1
        }
    ];

    recoveryCorrelationChart = new Chart(ctx, {
        data: {
            labels: labels,
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false
            },
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        usePointStyle: true,
                        boxWidth: compact ? 8 : 8,
                        boxHeight: 8,
                        ...(compact ? { font: { size: 10 } } : {}),
                        color: pal.textSecondary
                    }
                },
                tooltip: {
                    ...pal.tooltip,
                    callbacks: {
                        label: function(context) {
                            const val = context.raw;
                            if (val === null || val === undefined) return `${context.dataset.label}: --`;
                            if (context.dataset.label.includes('Resting Heart Rate')) {
                                return `Resting HR: ${val} BPM`;
                            }
                            if (context.dataset.label.includes('Body Battery')) {
                                return `Body Battery Peak: ${val}`;
                            }
                            if (isDurationMode) {
                                return `Durasi Tidur: ${val} Jam`;
                            }
                            return `Skor Tidur: ${val}`;
                        }
                    }
                }
            },
            scales: scales
        }
    });

    updateRecoveryInsightCard(history);
}

function updateRecoveryInsightCard(history) {
    if (!history || !Array.isArray(history)) return;

    const getActualSec = (d) => (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.getActualSleepSec)
        ? GarminAnalyticsEngine.getActualSleepSec(d)
        : (d && d.total_sleep_sec > 0 ? Number(d.total_sleep_sec) : null);

    // Filter valid days using actual sleep duration + sleep_score + body_battery_max
    const validDays = history.filter(d => {
        if (!d) return false;
        const sec = getActualSec(d);
        return d.sleep_score !== null && d.sleep_score !== undefined &&
            d.body_battery_max !== null && d.body_battery_max !== undefined &&
            sec !== null && sec > 0;
    });

    const badgeElem = document.getElementById("corrBadgeStatus");
    const windowElem = document.getElementById("corrWindowText");
    const headlineElem = document.getElementById("corrHeadline");
    const narrativeElem = document.getElementById("corrNarrativeText");
    const avgSleepElem = document.getElementById("corrAvgSleep");
    const avgSleepScoreElem = document.getElementById("corrAvgSleepScore");
    const avgBBElem = document.getElementById("corrAvgBB");
    const deltaBBElem = document.getElementById("corrDeltaBB");
    const avgRHRElem = document.getElementById("corrAvgRHR");
    const deltaRHRElem = document.getElementById("corrRHRDelta");

    if (windowElem) {
        const firstDt = history[0] && history[0].calendar_date ? history[0].calendar_date : null;
        const lastDt = history[history.length - 1] && history[history.length - 1].calendar_date ? history[history.length - 1].calendar_date : null;
        windowElem.textContent = (firstDt && lastDt)
            ? `Analisis ${history.length} Hari (${DashboardFormatters.formatDateRangeIndo(firstDt, lastDt)})`
            : `Analisis ${history.length} Hari`;
    }

    if (validDays.length === 0) {
        if (badgeElem) badgeElem.textContent = "Data Belum Lengkap";
        if (headlineElem) headlineElem.textContent = "Menunggu Sinkronisasi Data Tidur & Pemulihan";
        if (narrativeElem) narrativeElem.textContent = "Data pemulihan belum cukup untuk menganalisis korelasi fisiologis. Kenakan Garmin saat tidur untuk mencatat metrik.";
        if (avgSleepElem) avgSleepElem.textContent = "-";
        if (avgSleepScoreElem) avgSleepScoreElem.textContent = "Skor -";
        if (avgBBElem) avgBBElem.textContent = "-";
        if (deltaBBElem) deltaBBElem.textContent = "-";
        if (avgRHRElem) avgRHRElem.textContent = "-";
        if (deltaRHRElem) deltaRHRElem.textContent = "-";
        return;
    }

    const sleepScores = validDays.map(d => Number(d.sleep_score));
    const bbPeaks = validDays.map(d => Number(d.body_battery_max));
    const sleepDurationsHours = validDays.map(d => getActualSec(d) / 3600);
    const rhrs = validDays.map(d => Number(d.resting_hr || 0)).filter(v => v > 0);

    // 1. Pearson r correlation (Sleep Score vs BB Max) & Duration vs BB Max
    const rScore = calculatePearsonCorrelation(sleepScores, bbPeaks);
    const rScoreFmt = (rScore >= 0 ? "+" : "") + DashboardFormatters.formatNumber(rScore, 2);
    const rDur = calculatePearsonCorrelation(sleepDurationsHours, bbPeaks);
    const rDurFmt = (rDur >= 0 ? "+" : "") + DashboardFormatters.formatNumber(rDur, 2);

    if (badgeElem) {
        if (validDays.length < 10) {
            badgeElem.textContent = `Tren Akut (r = ${rScoreFmt})`;
        } else if (rScore >= 0.35) {
            badgeElem.textContent = `Korelasi Positif Terbukti (r = ${rScoreFmt})`;
        } else if (rScore >= 0.15) {
            badgeElem.textContent = `Korelasi Positif Moderat (r = ${rScoreFmt})`;
        } else if (rScore > -0.15) {
            badgeElem.textContent = `Korelasi Netral (r = ${rScoreFmt})`;
        } else {
            badgeElem.textContent = `Tren Berkebalikan (r = ${rScoreFmt})`;
        }
    }

    // 2. Average metrics (actual sleep duration)
    const avgHours = sleepDurationsHours.reduce((sum, h) => sum + h, 0) / sleepDurationsHours.length;
    const avgScore = Math.round(sleepScores.reduce((sum, s) => sum + s, 0) / sleepScores.length);
    const avgBBNum = bbPeaks.reduce((sum, b) => sum + b, 0) / bbPeaks.length;
    const avgBB = DashboardFormatters.formatNumber(avgBBNum, 1);
    const avgRHR = rhrs.length > 0 ? Math.round(rhrs.reduce((sum, hr) => sum + hr, 0) / rhrs.length) : null;

    // 3. OLS linear regression slope of (actualSleepHours, bbMax)
    const mx = avgHours;
    const my = bbPeaks.reduce((s, v) => s + v, 0) / bbPeaks.length;
    let cov = 0;
    let varX = 0;
    for (let i = 0; i < sleepDurationsHours.length; i++) {
        const dx = sleepDurationsHours[i] - mx;
        cov += dx * (bbPeaks[i] - my);
        varX += dx * dx;
    }
    const slopePerHour = varX > 0 ? (cov / varX) : 0;
    const slopeSign = slopePerHour >= 0 ? "+" : "";
    const slopeFmt = `${slopeSign}${DashboardFormatters.formatNumber(slopePerHour, 1)}`;

    // 4. Empirical bucket comparison (zero hardcoded fallbacks)
    const highSleepDays = validDays.filter(d => (getActualSec(d) / 3600) >= 7.0);
    const midOrHighDays = validDays.filter(d => (getActualSec(d) / 3600) >= 5.5);
    const lowSleepDays = validDays.filter(d => (getActualSec(d) / 3600) < 5.5);

    let upperBucket = null;
    let upperLabel = "";
    let lowerBucket = null;
    let lowerLabel = "";

    if (highSleepDays.length > 0 && lowSleepDays.length > 0) {
        upperBucket = highSleepDays;
        upperLabel = ">= 7,0 jam";
        lowerBucket = lowSleepDays;
        lowerLabel = "< 5,5 jam";
    } else if (midOrHighDays.length > 0 && lowSleepDays.length > 0) {
        upperBucket = midOrHighDays;
        upperLabel = ">= 5,5 jam";
        lowerBucket = lowSleepDays;
        lowerLabel = "< 5,5 jam";
    }

    let deltaBB = null;
    let avgBBUpper = null;
    let avgBBLower = null;
    let deltaRHR = null;

    if (upperBucket && lowerBucket) {
        avgBBUpper = upperBucket.reduce((s, d) => s + Number(d.body_battery_max), 0) / upperBucket.length;
        avgBBLower = lowerBucket.reduce((s, d) => s + Number(d.body_battery_max), 0) / lowerBucket.length;
        deltaBB = Math.round(avgBBUpper - avgBBLower);

        const rhrUpper = upperBucket.map(d => Number(d.resting_hr || 0)).filter(v => v > 0);
        const rhrLower = lowerBucket.map(d => Number(d.resting_hr || 0)).filter(v => v > 0);
        if (rhrUpper.length > 0 && rhrLower.length > 0) {
            const mUpper = rhrUpper.reduce((s, v) => s + v, 0) / rhrUpper.length;
            const mLower = rhrLower.reduce((s, v) => s + v, 0) / rhrLower.length;
            deltaRHR = Math.round(mUpper - mLower);
        }
    }

    if (headlineElem) {
        if (deltaBB !== null) {
            const deltaText = deltaBB > 0 ? `+${deltaBB}` : `${deltaBB}`;
            headlineElem.textContent = deltaBB >= 0
                ? `Tidur Lebih Panjang Konsisten Mendongkrak Body Battery Pagi (${deltaText} Poin)`
                : `Tren Body Battery Pagi terhadap Durasi Tidur Aktual (${deltaText} Poin)`;
        } else {
            headlineElem.textContent = `Hubungan Durasi Tidur Aktual vs Body Battery Pagi (${slopeFmt} poin/jam)`;
        }
    }

    if (narrativeElem) {
        if (upperBucket && lowerBucket) {
            const deltaSign = deltaBB > 0 ? "+" : "";
            const no7hNote = highSleepDays.length === 0 ? " (0 malam >= 7,0 jam)" : "";
            narrativeElem.textContent = `Pada ${validDays.length} malam dengan data lengkap${no7hNote}, tidur ${upperLabel} (n=${upperBucket.length}) menghasilkan puncak Body Battery rata-rata ${DashboardFormatters.formatNumber(avgBBUpper, 1)}, dibandingkan ${DashboardFormatters.formatNumber(avgBBLower, 1)} saat tidur ${lowerLabel} (n=${lowerBucket.length}; selisih ${deltaSign}${deltaBB} poin). Regresi linear mencatat kemiringan ${slopeFmt} poin/jam tidur aktual (r = ${rDurFmt}).`;
        } else {
            narrativeElem.textContent = `Pada ${validDays.length} malam dengan data lengkap, regresi linear mencatat perubahan ${slopeFmt} poin Body Battery per jam tidur aktual (r = ${rDurFmt}), dengan rata-rata Body Battery puncak ${avgBB}.`;
        }
    }

    if (avgSleepElem) avgSleepElem.textContent = DashboardFormatters.formatDuration(Math.round(avgHours * 3600), "compact");
    if (avgSleepScoreElem) avgSleepScoreElem.textContent = `Skor ${avgScore}`;
    if (avgBBElem) avgBBElem.textContent = avgBB;
    if (deltaBBElem) {
        if (deltaBB !== null) {
            const deltaText = deltaBB > 0 ? `+${deltaBB}` : `${deltaBB}`;
            deltaBBElem.textContent = `${deltaText} Poin Efek Tidur`;
        } else {
            deltaBBElem.textContent = `${slopeFmt} poin/jam`;
        }
    }
    if (avgRHRElem) avgRHRElem.textContent = avgRHR !== null ? `${avgRHR} BPM` : "-";
    if (deltaRHRElem) {
        deltaRHRElem.textContent = deltaRHR !== null
            ? `${deltaRHR > 0 ? "+" : ""}${deltaRHR} BPM (${upperLabel})`
            : "Data bucket belum cukup";
    }
}

const ACTIVITY_TYPE_LABELS = {
    running: "Lari",
    cycling: "Sepeda",
    strength_training: "Strength",
    walking: "Jalan Kaki",
    paddelball: "Padel",
    tennis_v2: "Tenis",
    breathwork: "Breathwork"
};

const ACTIVITY_TYPE_SVG = {
    running: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16l4-2 3 3 5-5"/><circle cx="14" cy="4" r="2"/><path d="M9 10l3-3 4 2 4 4"/></svg>`,
    cycling: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm-3 11.5L8.5 10H14l2.5 4.5"/><path d="M12 17.5V14l4-3.5"/></svg>`,
    strength_training: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 5v14M18 5v14M2 9v6M22 9v6M6 12h12"/></svg>`,
    walking: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4" r="1.5"/><path d="M7 21l3-7 3 2 3 5"/><path d="M10 14l1-5 4 2 2 4"/></svg>`,
    paddelball: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18M12 3a9 9 0 0 1 0 18"/></svg>`,
    tennis_v2: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M6.3 6.3a8.5 8.5 0 0 1 0 11.4"/><path d="M17.7 6.3a8.5 8.5 0 0 0 0 11.4"/></svg>`,
    breathwork: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4"/></svg>`
};

function getFilteredSortedActivities() {
    if (!dashboardData || !Array.isArray(dashboardData.activities)) return [];
    let activities = dashboardData.activities;
    if (currentActivityFilter !== "all") {
        activities = activities.filter(a => a.activity_type === currentActivityFilter);
    }
    if (currentActivitySearch) {
        activities = activities.filter(a => activityMatchesSearch(a, currentActivitySearch));
    }
    return sortActivities(activities, currentActivitySort);
}

function renderActivities() {
    const container = document.getElementById("activitiesGrid");
    if (!container || !dashboardData) return;

    const activities = getFilteredSortedActivities();
    const countEl = document.getElementById("activityResultsCount");
    const loadMoreBtn = document.getElementById("loadMoreActivitiesBtn");

    if (activities.length === 0) {
        if (countEl) countEl.textContent = "0 aktivitas ditemukan";
        if (loadMoreBtn && loadMoreBtn.style) loadMoreBtn.style.display = "none";
        container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 30px;">Tidak ada aktivitas yang sesuai dengan kriteria filter atau pencarian.</div>`;
        return;
    }

    const visibleActivities = activities.slice(0, activitiesDisplayLimit);
    if (countEl) {
        countEl.textContent = `Menampilkan ${visibleActivities.length} dari ${activities.length} aktivitas`;
    }
    if (loadMoreBtn) {
        if (activities.length > activitiesDisplayLimit) {
            if (loadMoreBtn.style) loadMoreBtn.style.display = "inline-flex";
            const remaining = activities.length - activitiesDisplayLimit;
            const labelSpan = typeof loadMoreBtn.querySelector === "function" ? loadMoreBtn.querySelector("span") : null;
            if (labelSpan) {
                labelSpan.textContent = `Tampilkan Lebih Banyak (+${Math.min(30, remaining)} dari ${remaining} tersisa)`;
            } else {
                loadMoreBtn.textContent = `Tampilkan Lebih Banyak (+${Math.min(30, remaining)})`;
            }
        } else if (loadMoreBtn.style) {
            loadMoreBtn.style.display = "none";
        }
    }

    container.innerHTML = visibleActivities.map(a => {
        const typeLabels = ACTIVITY_TYPE_LABELS;
        const typeSvgMap = ACTIVITY_TYPE_SVG;
        const iconSvg = typeSvgMap[a.activity_type] || `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/></svg>`;
        const typeBadge = typeLabels[a.activity_type] || a.activity_type;
        const distKm = a.distance_m ? `${DashboardFormatters.formatNumber(a.distance_m / 1000, 2)} km` : "-";
        const durMin = a.duration_sec ? DashboardFormatters.formatDuration(a.duration_sec, "compact") : "-";
        const avgHr = a.avg_hr ? `${DashboardFormatters.formatNumber(Math.round(a.avg_hr), 0)} bpm` : "-";
        const cal = (a.calories != null && Number(a.calories) > 0) ? `${DashboardFormatters.formatNumber(Math.round(a.calories), 0)} kcal` : "-";
        const isSelected = selectedCompareActivityIds.includes(String(a.activity_id));
        const cardSelectedClass = isSelected ? " is-comparing" : "";
        const safeId = escapeHtml(a.activity_id);
        const safeName = escapeHtml(a.activity_name || "Aktivitas");
        const safeAriaLabel = escapeHtml(`Lihat detail ${a.activity_name || typeBadge}`);
        const safeTypeBadge = escapeHtml(typeBadge);
        const safeTime = escapeHtml(formatActivityDateTime(a.start_time_local, a.calendar_date));
        const safeLoc = a.location_name ? `• ${escapeHtml(a.location_name)}` : "";
        let strainBadgeHtml = "";
        if (typeof GarminAnalyticsEngine !== "undefined" && typeof GarminAnalyticsEngine.computeActivityStrainSummary === "function") {
            const stSum = GarminAnalyticsEngine.computeActivityStrainSummary(a, null, dashboardData ? dashboardData.hr_zones_profile : null);
            const stTone = toneClassFromToken(stSum.colorToken);
            strainBadgeHtml = `<span class="act-strain-badge ${stTone}" title="Estimasi Session Strain: ${escapeHtml(stSum.strainLevel)}">${DashboardFormatters.formatNumber(stSum.sessionStrain, 1)} Strain</span>`;
        }

        return `
        <div class="activity-item${cardSelectedClass}" data-activity-id="${safeId}" tabindex="0" role="button" aria-label="${safeAriaLabel}">
            <div class="act-head">
                <span class="act-name">${safeName}</span>
                <span class="act-badge">${iconSvg}<span>${safeTypeBadge}</span></span>
            </div>
            <div class="act-time">${safeTime} ${safeLoc} ${strainBadgeHtml}</div>
            <div class="act-metrics">
                <div class="act-met-item">
                    <span class="act-met-val">${distKm}</span>
                    <span class="act-met-lbl">Jarak</span>
                </div>
                <div class="act-met-item">
                    <span class="act-met-val">${durMin}</span>
                    <span class="act-met-lbl">Durasi</span>
                </div>
                <div class="act-met-item">
                    <span class="act-met-val">${avgHr}</span>
                    <span class="act-met-lbl">Avg HR</span>
                </div>
                <div class="act-met-item">
                    <span class="act-met-val">${cal}</span>
                    <span class="act-met-lbl">Kalori</span>
                </div>
            </div>
            <div class="act-footer">
                <button type="button" 
                        class="act-compare-btn${isSelected ? ' active' : ''}" 
                        data-activity-id="${safeId}" 
                        aria-pressed="${isSelected ? 'true' : 'false'}"
                        title="${isSelected ? 'Batalkan pilihan perbandingan' : 'Pilih aktivitas ini untuk dibandingkan'}">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        ${isSelected 
                            ? '<polyline points="20 6 9 17 4 12"></polyline>' 
                            : '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'}
                    </svg>
                    <span>${isSelected ? "Terpilih" : "Bandingkan"}</span>
                </button>
            </div>
        </div>
        `;
    }).join("");
}

// =============================================================================
// ACTIVITY DETAIL MODAL CONTROLLER & FORMATTERS (Milestone 1)
// =============================================================================

let modalPreviousFocus = null;
let currentModalActivityId = null;

function setupActivityModal() {
    const activitiesGrid = document.getElementById("activitiesGrid");
    const modal = document.getElementById("activityModal");
    const closeBtn = document.getElementById("modalCloseBtn");

    if (activitiesGrid) {
        // Event delegation for mouse click on cards
        activitiesGrid.addEventListener("click", (e) => {
            // Guard: If click originated on or inside .act-compare-btn, handle comparison and DO NOT open modal
            const compareBtn = e.target.closest(".act-compare-btn");
            if (compareBtn) {
                e.stopPropagation();
                e.preventDefault();
                const actId = compareBtn.dataset.activityId;
                toggleCompareActivity(actId);
                return;
            }
            const card = e.target.closest(".activity-item");
            if (card && card.dataset.activityId) {
                openActivityModal(card.dataset.activityId);
            }
        });

        // Event delegation for keyboard Enter / Space on focused cards
        activitiesGrid.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                if (e.target.closest(".act-compare-btn")) {
                    return; // native button interaction
                }
                const card = e.target.closest(".activity-item");
                if (card && card.dataset.activityId) {
                    e.preventDefault();
                    openActivityModal(card.dataset.activityId);
                }
            }
        });
    }

    if (closeBtn) {
        closeBtn.addEventListener("click", () => {
            closeActivityModal();
        });
    }

    const prevBtn = document.getElementById("modalPrevBtn");
    if (prevBtn) {
        prevBtn.addEventListener("click", () => {
            stepActivityModal(-1);
        });
    }

    const nextBtn = document.getElementById("modalNextBtn");
    if (nextBtn) {
        nextBtn.addEventListener("click", () => {
            stepActivityModal(1);
        });
    }

    if (modal) {
        // Close on backdrop click (outside dialog content)
        modal.addEventListener("click", (e) => {
            if (e.target === modal) {
                closeActivityModal();
            }
        });

        // Focus trapping inside modal
        modal.addEventListener("keydown", (e) => {
            if (e.key === "Tab") {
                const rawFocusables = modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
                const focusables = Array.from(rawFocusables || []).filter(el => !el.disabled);
                if (focusables.length === 0) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];

                const isInsideModal = typeof modal.contains === 'function'
                    ? modal.contains(document.activeElement)
                    : focusables.includes(document.activeElement);

                if (!isInsideModal) {
                    e.preventDefault();
                    if (e.shiftKey) {
                        last.focus();
                    } else {
                        first.focus();
                    }
                    return;
                }

                if (e.shiftKey) {
                    if (document.activeElement === first) {
                        e.preventDefault();
                        last.focus();
                    }
                } else {
                    if (document.activeElement === last) {
                        e.preventDefault();
                        first.focus();
                    }
                }
            }
        });
    }

    // Global listener for Escape key dismissal & modal ArrowLeft/ArrowRight navigation
    document.addEventListener("keydown", (e) => {
        if (!e) return;
        if (e.key === "Escape") {
            if (isActivityModalOpen()) {
                closeActivityModal();
            } else if (activeKpiType) {
                closeKpiDrilldown();
            }
        } else if (e.key === "ArrowLeft" && isActivityModalOpen()) {
            stepActivityModal(-1);
        } else if (e.key === "ArrowRight" && isActivityModalOpen()) {
            stepActivityModal(1);
        }
    });
}

function getModalActivitySteppingList(activityId) {
    const filtered = getFilteredSortedActivities();
    const idxInFiltered = filtered.findIndex(a => String(a.activity_id) === String(activityId));
    if (idxInFiltered >= 0) {
        return { list: filtered, idx: idxInFiltered };
    }
    const all = (dashboardData && Array.isArray(dashboardData.activities)) ? dashboardData.activities : [];
    const idxInAll = all.findIndex(a => String(a.activity_id) === String(activityId));
    return { list: all, idx: idxInAll };
}

function updateModalNavButtons(activityId) {
    const prevBtn = document.getElementById("modalPrevBtn");
    const nextBtn = document.getElementById("modalNextBtn");
    if (!prevBtn && !nextBtn) return;

    const { list, idx } = getModalActivitySteppingList(activityId);
    if (idx === -1 || list.length === 0) {
        if (prevBtn) prevBtn.disabled = true;
        if (nextBtn) nextBtn.disabled = true;
        return;
    }
    if (prevBtn) prevBtn.disabled = idx <= 0;
    if (nextBtn) nextBtn.disabled = idx >= list.length - 1;
}

function stepActivityModal(delta) {
    if (!isActivityModalOpen() || currentModalActivityId === null) return;
    const { list, idx } = getModalActivitySteppingList(currentModalActivityId);
    if (idx === -1) return;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const targetActivity = list[targetIdx];
    if (targetActivity) {
        openActivityModal(targetActivity.activity_id, true);
    }
}

function isActivityModalOpen() {
    const modal = document.getElementById("activityModal");
    return modal && (modal.classList.contains("is-open") || modal.classList.contains("active"));
}

function openActivityModal(activityId, preserveFocus = false) {
    const modal = document.getElementById("activityModal");
    if (!modal || !dashboardData || !dashboardData.activities) return;

    const activity = dashboardData.activities.find(a => String(a.activity_id) === String(activityId));
    if (!activity) return;

    const alreadyOpen = isActivityModalOpen();
    currentModalActivityId = activityId;
    if (!preserveFocus && !alreadyOpen) {
        modalPreviousFocus = document.activeElement;
    }

    populateActivityModalData(activity);
    updateModalNavButtons(activityId);

    modal.classList.add("is-open");
    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");

    if (!preserveFocus && !alreadyOpen) {
        const closeBtn = document.getElementById("modalCloseBtn");
        if (closeBtn) {
            setTimeout(() => closeBtn.focus(), 50);
        }
    }
}

function closeActivityModal() {
    const modal = document.getElementById("activityModal");
    if (!modal) return;

    modal.classList.remove("is-open");
    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");

    // Check if modalPreviousFocus is still connected; if disconnected due to 15s auto-polling, fallback
    if (modalPreviousFocus && modalPreviousFocus.isConnected && typeof modalPreviousFocus.focus === "function") {
        modalPreviousFocus.focus();
    } else {
        const fallbackCard = currentModalActivityId ? document.querySelector('#activitiesGrid [data-activity-id="' + currentModalActivityId + '"]') : null;
        if (fallbackCard && typeof fallbackCard.focus === "function") {
            fallbackCard.focus();
        } else {
            const grid = document.getElementById("activitiesGrid");
            if (grid && typeof grid.focus === "function") {
                grid.focus();
            }
        }
    }
    modalPreviousFocus = null;
    currentModalActivityId = null;
}

function populateActivityModalData(a) {
    const typeLabels = ACTIVITY_TYPE_LABELS;

    const typeSvgMap = {
        running: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16l4-2 3 3 5-5"/><circle cx="14" cy="4" r="2"/><path d="M9 10l3-3 4 2 4 4"/></svg>`,
        cycling: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm-3 11.5L8.5 10H14l2.5 4.5"/><path d="M12 17.5V14l4-3.5"/></svg>`,
        strength_training: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 5v14M18 5v14M2 9v6M22 9v6M6 12h12"/></svg>`,
        walking: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4" r="1.5"/><path d="M7 21l3-7 3 2 3 5"/><path d="M10 14l1-5 4 2 2 4"/></svg>`,
        paddelball: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18M12 3a9 9 0 0 1 0 18"/></svg>`,
        tennis_v2: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M6.3 6.3a8.5 8.5 0 0 1 0 11.4"/><path d="M17.7 6.3a8.5 8.5 0 0 0 0 11.4"/></svg>`,
        breathwork: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4"/></svg>`
    };

    const typeBadge = typeLabels[a.activity_type] || a.activity_type || "Aktivitas";
    const iconSvg = typeSvgMap[a.activity_type] || `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/></svg>`;

    // 1. Header Elements
    const badgeEl = document.getElementById("modalActivityBadge");
    if (badgeEl) {
        const safeBadge = String(typeBadge).replace(/[&<>"']/g, "");
        badgeEl.innerHTML = `${iconSvg}<span>${safeBadge}</span>`;
    }

    const titleEl = document.getElementById("modalActivityTitle");
    if (titleEl) {
        titleEl.textContent = a.activity_name || typeBadge;
    }

    const timeEl = document.getElementById("modalActivityTime");
    if (timeEl) {
        timeEl.textContent = formatActivityDateTime(a.start_time_local, a.calendar_date);
    }

    const locEl = document.getElementById("modalActivityLocation");
    const locTextEl = document.getElementById("modalLocationText");
    if (locEl && locTextEl) {
        if (a.location_name && String(a.location_name).trim().length > 0) {
            locTextEl.textContent = a.location_name;
            locEl.style.display = "inline-flex";
        } else {
            locEl.style.display = "none";
        }
    }

    // 2. Primary Metrics
    const distEl = document.getElementById("modalValDistance");
    if (distEl) {
        if (a.distance_m && a.distance_m > 0) {
            distEl.textContent = `${DashboardFormatters.formatNumber(a.distance_m / 1000, 2)} km`;
        } else {
            distEl.textContent = "-";
        }
    }

    const durEl = document.getElementById("modalValDuration");
    if (durEl) {
        durEl.textContent = formatDuration(a.duration_sec);
    }

    const lblPaceEl = document.getElementById("modalLblPace");
    const valPaceEl = document.getElementById("modalValPace");
    if (lblPaceEl && valPaceEl) {
        const paceData = formatPaceOrSpeed(a);
        lblPaceEl.textContent = paceData.label;
        valPaceEl.textContent = paceData.value;
    }

    const strainEl = document.getElementById("modalValStrain");
    if (strainEl) {
        if (typeof GarminAnalyticsEngine !== "undefined" && typeof GarminAnalyticsEngine.computeActivityStrainSummary === "function") {
            const stSum = GarminAnalyticsEngine.computeActivityStrainSummary(a, null, dashboardData ? dashboardData.hr_zones_profile : null);
            strainEl.textContent = `${DashboardFormatters.formatNumber(stSum.sessionStrain, 1)} (${stSum.strainLevel})`;
        } else {
            strainEl.textContent = "-";
        }
    }

    const calEl = document.getElementById("modalValCalories");
    if (calEl) {
        calEl.textContent = a.calories && a.calories > 0 ? `${DashboardFormatters.formatNumber(Math.round(a.calories), 0)} kcal` : "-";
    }

    // 3. Heart Rate & Elevation Section
    const hrZoneEl = document.getElementById("modalHRZoneTag");
    if (hrZoneEl) {
        hrZoneEl.textContent = getHeartRateZoneTag(a.avg_hr);
    }

    const avgHrEl = document.getElementById("modalValAvgHR");
    if (avgHrEl) {
        avgHrEl.textContent = a.avg_hr ? a.avg_hr : "--";
    }

    const maxHrEl = document.getElementById("modalValMaxHR");
    if (maxHrEl) {
        maxHrEl.textContent = a.max_hr ? a.max_hr : "--";
    }

    renderModalHRZoneBar(a, dashboardData ? dashboardData.hr_zones_profile : null);

    const elevEl = document.getElementById("modalValElevation");
    if (elevEl) {
        if (a.elevation_gain_m !== null && a.elevation_gain_m !== undefined && !isNaN(a.elevation_gain_m)) {
            elevEl.textContent = Math.round(a.elevation_gain_m) + " m";
        } else {
            elevEl.textContent = "--";
        }
    }

    const stepsEl = document.getElementById("modalValSteps");
    if (stepsEl) {
        if (a.steps !== null && a.steps !== undefined && !isNaN(a.steps)) {
            stepsEl.textContent = Number(a.steps).toLocaleString("id-ID");
        } else {
            stepsEl.textContent = "--";
        }
    }

    // 4. Training Effect Section
    const aerobicScore = typeof a.aerobic_training_effect === "number" ? a.aerobic_training_effect : 0.0;
    const anaerobicScore = typeof a.anaerobic_training_effect === "number" ? a.anaerobic_training_effect : 0.0;
    const teInterpretation = getTrainingEffectInterpretation(a.training_effect_label, aerobicScore, anaerobicScore);

    const teBadgeEl = document.getElementById("modalTEBadge");
    if (teBadgeEl) {
        teBadgeEl.textContent = teInterpretation.badgeText;
        teBadgeEl.className = "modal-te-badge te-badge-" + teInterpretation.badgeClass;
    }

    const valAerobicEl = document.getElementById("modalValAerobicTE");
    const barAerobicEl = document.getElementById("modalBarAerobicTE");
    const hintAerobicEl = document.getElementById("modalHintAerobicTE");
    if (valAerobicEl) {
        valAerobicEl.textContent = `${DashboardFormatters.formatNumber(aerobicScore, 1)} / 5,0`;
    }
    const aerobicPct = Math.min(100, Math.max(0, (aerobicScore / 5.0) * 100));
    if (hintAerobicEl) {
        hintAerobicEl.textContent = teInterpretation.aerobicHint;
    }

    const valAnaerobicEl = document.getElementById("modalValAnaerobicTE");
    const barAnaerobicEl = document.getElementById("modalBarAnaerobicTE");
    const hintAnaerobicEl = document.getElementById("modalHintAnaerobicTE");
    if (valAnaerobicEl) {
        valAnaerobicEl.textContent = `${DashboardFormatters.formatNumber(anaerobicScore, 1)} / 5,0`;
    }
    const anaerobicPct = Math.min(100, Math.max(0, (anaerobicScore / 5.0) * 100));
    if (hintAnaerobicEl) {
        hintAnaerobicEl.textContent = teInterpretation.anaerobicHint;
    }

    const isExplicitReducedTE = typeof document === 'undefined' ||
        !document.documentElement ||
        (document.documentElement.getAttribute && document.documentElement.getAttribute('data-reduced-motion') === 'true');
    const prefersReducedMotionTE = isExplicitReducedTE &&
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hasRAFTE = typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function';

    if (barAerobicEl) {
        if (prefersReducedMotionTE || !hasRAFTE) {
            barAerobicEl.style.width = aerobicPct + "%";
        } else {
            barAerobicEl.style.width = "0%";
            window.requestAnimationFrame(() => {
                barAerobicEl.style.width = aerobicPct + "%";
            });
        }
    }

    if (barAnaerobicEl) {
        if (prefersReducedMotionTE || !hasRAFTE) {
            barAnaerobicEl.style.width = anaerobicPct + "%";
        } else {
            barAnaerobicEl.style.width = "0%";
            window.requestAnimationFrame(() => {
                barAnaerobicEl.style.width = anaerobicPct + "%";
            });
        }
    }

    const teDescEl = document.getElementById("modalTEDesc");
    if (teDescEl) {
        teDescEl.textContent = teInterpretation.description;
    }

    // 5. Goal-Based Session Evaluation (P2-3)
    renderActivityGoalEvaluation(a, null);
}

// -----------------------------------------------------------------------------
// Formatters & Utility Functions
// -----------------------------------------------------------------------------

function formatActivityDateTime(localStr, calDate) {
    if (!localStr && !calDate) return "-";
    const str = localStr || calDate;
    const datePart = DashboardFormatters.formatDateIndo(str);
    const hasTime = /(?:T|\s)\d{1,2}[:.]\d{2}/.test(String(str));
    if (hasTime) {
        const timePart = DashboardFormatters.formatTime24(str);
        return `${datePart}, ${timePart}`;
    }
    return datePart;
}

function formatDuration(sec) {
    return DashboardFormatters.formatDuration(sec, "hms");
}

function formatPaceOrSpeed(a) {
    if (a.activity_type === "cycling") {
        let speedKmh = null;
        if (a.avg_speed_mps && a.avg_speed_mps > 0) {
            speedKmh = a.avg_speed_mps * 3.6;
        } else if (a.distance_m && a.distance_m > 0 && a.duration_sec && a.duration_sec > 0) {
            speedKmh = (a.distance_m / 1000) / (a.duration_sec / 3600);
        }
        return {
            label: "Kecepatan Rata-rata",
            value: speedKmh ? `${DashboardFormatters.formatNumber(speedKmh, 1)} km/jam` : "-"
        };
    }

    if (a.activity_type === "running" || a.activity_type === "walking") {
        let paceSec = a.avg_pace_sec_km;
        if (!paceSec && a.distance_m && a.distance_m > 0 && a.duration_sec && a.duration_sec > 0) {
            paceSec = a.duration_sec / (a.distance_m / 1000);
        }

        if (paceSec && paceSec > 0 && isFinite(paceSec)) {
            let paceMin = Math.floor(paceSec / 60);
            let paceRemSec = Math.round(paceSec % 60);
            if (paceRemSec === 60) {
                paceMin += 1;
                paceRemSec = 0;
            }
            if (paceMin > 30 || (paceMin === 30 && paceRemSec > 0)) {
                return {
                    label: "Pace Rata-rata",
                    value: "--"
                };
            }
            const paddedSec = paceRemSec < 10 ? "0" + paceRemSec : paceRemSec;
            return {
                label: "Pace Rata-rata",
                value: `${paceMin}:${paddedSec} /km`
            };
        }
        return {
            label: "Pace Rata-rata",
            value: "--"
        };
    }

    return {
        label: "Pace Rata-rata",
        value: "--"
    };
}

function getHeartRateZoneTag(avgHr) {
    if (!avgHr || isNaN(avgHr) || avgHr <= 0) return "Zona Tidak Tersedia";
    if (avgHr < 115) return "Zona 1 • Pemulihan Aktif";
    if (avgHr < 135) return "Zona 2 • Aerobik Ringan / Fat Burn";
    if (avgHr < 152) return "Zona 3 • Aerobik Sedang / Tempo";
    if (avgHr < 168) return "Zona 4 • Threshold / Ambang Laktat";
    return "Zona 5 • Anaerobik Maksimal";
}

function getTrainingEffectInterpretation(teLabel, aerobicScore, anaerobicScore) {
    const rawLabel = (teLabel || "").toUpperCase();

    if (rawLabel === "AEROBIC_BASE") {
        return {
            badgeText: "AEROBIC BASE",
            badgeClass: "aerobic",
            aerobicHint: "Membangun efisiensi dan daya tahan dasar kardiovaskular",
            anaerobicHint: "Dampak anaerobik minimal",
            description: "Sesi ini membangun kapasitas kardiovaskular dasar dan efisiensi metabolisme lemak, mempercepat regenerasi mitokondria tanpa membebani sistem saraf simpatik."
        };
    }

    if (rawLabel === "RECOVERY") {
        return {
            badgeText: "PEMULIHAN",
            badgeClass: "recovery",
            aerobicHint: "Memfasilitasi sirkulasi dan pemulihan aktif",
            anaerobicHint: "Bebas dari beban stres neuromuskular",
            description: "Aktivitas berintensitas ringan yang mempercepat pembuangan metabolit otot dan melancarkan aliran darah tanpa menambah akumulasi kelelahan sistemik."
        };
    }

    if (rawLabel === "TEMPO") {
        return {
            badgeText: "TEMPO",
            badgeClass: "tempo",
            aerobicHint: "Meningkatkan daya tahan kecepatan berkelanjutan",
            anaerobicHint: "Dampak stimulus neuromuskular moderat",
            description: "Latihan intensitas sedang-tinggi yang mengoptimalkan ritme lari dan kapasitas ambang batas aerobik tubuh untuk performa jarak jauh."
        };
    }

    if (rawLabel === "ANAEROBIC_CAPACITY") {
        return {
            badgeText: "KAPASITAS ANAEROBIK",
            badgeClass: "anaerobic",
            aerobicHint: "Stimulasi sistem kardiopulmonal intensif",
            anaerobicHint: "Toleransi akumulasi laktat & daya ledak tinggi",
            description: "Stimulasi jalur glikolitik yang meningkatkan kapasitas toleransi laktat tubuh, sangat efektif meningkatkan kecepatan puncak dan daya ledak otot."
        };
    }

    if (rawLabel === "VO2_MAX") {
        return {
            badgeText: "VO2 MAX",
            badgeClass: "vo2max",
            aerobicHint: "Peningkatan volume penyerapan oksigen maksimal",
            anaerobicHint: "Daya tahan laktat tinggi",
            description: "Stimulasi intensitas tinggi di dekat batas kapasitas aerobik yang memicu hipertrofi volume sekuncup jantung dan penyerapan O2 maksimal."
        };
    }

    // Default / UNKNOWN fallback
    if (aerobicScore >= 2.5) {
        return {
            badgeText: "PENGEMBANGAN AEROBIK",
            badgeClass: "aerobic",
            aerobicHint: "Memberikan rangsangan adaptasi kardiovaskular positif",
            anaerobicHint: anaerobicScore > 1.0 ? "Dukungan anaerobik ringan" : "Beban anaerobik terkontrol",
            description: "Sesi olahraga memberikan stimulus efektif untuk memperkuat kapasitas paru, daya pompa jantung, dan ketahanan fisik fungsional."
        };
    }

    if (aerobicScore >= 1.0) {
        return {
            badgeText: "PEMELIHARAAN AEROBIK",
            badgeClass: "recovery",
            aerobicHint: "Mempertahankan tingkat kebugaran kardio saat ini",
            anaerobicHint: "Tanpa stres anaerobik signifikan",
            description: "Beban kerja optimal untuk menjaga kebugaran dasar dan mobilitas metabolik tanpa menimbulkan risiko kelelahan berlebih."
        };
    }

    return {
        badgeText: "AKTIVITAS RINGAN",
        badgeClass: "neutral",
        aerobicHint: "Dampak aerobik minimal",
        anaerobicHint: "Tanpa beban anaerobik",
        description: "Aktivitas ringan yang menjaga fleksibilitas fisik dan mobilitas tubuh tanpa memicu stres fisiologis yang berarti."
    };
}

function renderAICoachIntelligence() {
    if (!dashboardData) return;

    const days = Array.isArray(dashboardData.daily_history) ? dashboardData.daily_history : [];
    const activeDate = (typeof selectedCycleDate === "string" && selectedCycleDate)
        ? selectedCycleDate
        : (latestAnalyticsResult && latestAnalyticsResult.latestDate ? latestAnalyticsResult.latestDate : null);

    const hasEngine = typeof GarminAnalyticsEngine !== "undefined";
    const dayMetrics = (hasEngine && GarminAnalyticsEngine.getMetricsForDate)
        ? GarminAnalyticsEngine.getMetricsForDate(activeDate, dashboardData, latestAnalyticsResult)
        : null;
    const rolling30 = (hasEngine && GarminAnalyticsEngine.getRollingMetrics)
        ? GarminAnalyticsEngine.getRollingMetrics(30, activeDate, dashboardData)
        : null;
    const targets = (hasEngine && GarminAnalyticsEngine.getPerformanceTargets)
        ? GarminAnalyticsEngine.getPerformanceTargets(dashboardData)
        : { fiveKLabel: "Sub-25 menit", vigorousMinutesTarget: 75, vigorousDaysTarget: 3, sleepHoursTarget: 7.5 };

    const minSteps = rolling30 ? rolling30.minSteps : null;
    const maxSteps = rolling30 ? rolling30.maxSteps : null;
    const avgSleepHoursNum = rolling30 ? rolling30.avgActualSleepHours : null;
    const avgSleepHoursStr = avgSleepHoursNum !== null ? DashboardFormatters.formatNumber(avgSleepHoursNum, 1) : null;
    const avgSleepScore = rolling30 ? rolling30.avgSleepScore : null;
    const avgStress = rolling30 ? rolling30.avgStress : null;

    const avgSleepLabel = document.getElementById("avgSleepHoursLabel");
    if (avgSleepLabel && rolling30 && rolling30.dateRangeLabel) {
        avgSleepLabel.textContent = `Rata-rata Tidur (${rolling30.dateRangeLabel})`;
    }
    const avgSleepElem = document.getElementById("avgSleepHoursStat");
    if (avgSleepElem) {
        avgSleepElem.textContent = avgSleepHoursNum !== null
            ? DashboardFormatters.formatDuration(Math.round(avgSleepHoursNum * 3600), "compact")
            : "-";
    }

    const sleepBadge = document.getElementById("sleepQualityBadge");
    if (sleepBadge) {
        if (avgSleepHoursNum === null) {
            sleepBadge.textContent = "-";
            sleepBadge.className = "q-status status-warning";
        } else if (avgSleepHoursNum >= 7.5) {
            sleepBadge.textContent = "Target Tercapai";
            sleepBadge.className = "q-status status-success";
        } else {
            const deficit = Math.max(0.1, 7.5 - avgSleepHoursNum);
            sleepBadge.textContent = `Perlu +${DashboardFormatters.formatNumber(deficit, 1)} jam`;
            sleepBadge.className = "q-status status-warning";
        }
    }

    const vMin = rolling30 ? rolling30.vigorousMinutesAvg : null;
    const vTarget = rolling30 ? rolling30.vigorousMinutesTarget : targets.vigorousMinutesTarget;
    const vDays = rolling30 && rolling30.vigorousDaysAvg !== null ? DashboardFormatters.formatNumber(rolling30.vigorousDaysAvg, 1) : null;
    const vDaysTarget = rolling30 ? rolling30.vigorousDaysTarget : targets.vigorousDaysTarget;

    const vElem = document.getElementById("vigorousMinStat");
    if (vElem) vElem.textContent = vMin !== null ? `${vMin} Min / Mgg` : "-";

    const vBadge = document.getElementById("vigorousTargetBadge");
    if (vBadge) {
        if (vMin === null) {
            vBadge.textContent = "-";
            vBadge.className = "q-status status-warning";
        } else if (vMin >= vTarget) {
            vBadge.textContent = "Target Tercapai";
            vBadge.className = "q-status status-success";
        } else {
            vBadge.textContent = `Target ${vTarget} Min`;
            vBadge.className = "q-status status-warning";
        }
    }

    const vo2Val = rolling30 ? rolling30.vo2MaxRun : null;
    const vo2Elem = document.getElementById("vo2MaxStat");
    if (vo2Elem) vo2Elem.textContent = vo2Val !== null ? `${DashboardFormatters.formatNumber(Number(vo2Val), 1)} ml/kg/min` : "-";

    const vo2Badge = document.getElementById("vo2CategoryBadge");
    if (vo2Badge) {
        if (vo2Val === null) {
            vo2Badge.textContent = "-";
            vo2Badge.className = "q-status status-warning";
        } else if (vo2Val >= 52) {
            vo2Badge.textContent = "Kategori Unggul";
            vo2Badge.className = "q-status status-success";
        } else if (vo2Val >= 46) {
            vo2Badge.textContent = "Kategori Bagus";
            vo2Badge.className = "q-status status-success";
        } else {
            vo2Badge.textContent = "Cukup Baik";
            vo2Badge.className = "q-status status-warning";
        }
    }

    const latestRhr = dayMetrics ? dayMetrics.rhr : null;
    const rhrStatEl = document.getElementById("rhrStat");
    if (rhrStatEl) {
        rhrStatEl.textContent = (latestRhr !== null && !isNaN(latestRhr)) ? `${Math.round(latestRhr)} BPM` : "-";
    }

    const rhrBadge = document.getElementById("rhrStatusBadge");
    if (rhrBadge) {
        if (latestRhr === null || isNaN(latestRhr)) {
            rhrBadge.textContent = "-";
            rhrBadge.className = "q-status status-warning";
        } else if (latestRhr <= 58) {
            rhrBadge.textContent = "Sangat Sehat";
            rhrBadge.className = "q-status status-success";
        } else if (latestRhr <= 65) {
            rhrBadge.textContent = "Normal Baik";
            rhrBadge.className = "q-status status-success";
        } else {
            rhrBadge.textContent = "Perlu Pemulihan";
            rhrBadge.className = "q-status status-warning";
        }
    }

    const engineRec = (dayMetrics && dayMetrics.recovery)
        ? dayMetrics.recovery
        : ((latestAnalyticsResult && latestAnalyticsResult.recovery && latestAnalyticsResult.recovery.latest)
            ? latestAnalyticsResult.recovery.latest
            : null);

    let readiness = null;
    if (engineRec && engineRec.score !== null && engineRec.score !== undefined && Number.isFinite(Number(engineRec.score))) {
        readiness = Math.max(0, Math.min(100, Math.round(Number(engineRec.score))));
    } else if (days.length === 0) {
        readiness = 76;
    }

    const readinessEl = document.getElementById("readinessScoreVal") || document.getElementById("readinessScore");
    if (readinessEl) {
        cancelCountUpAnimation(readinessEl);
        if (readiness !== null) {
            if (readinessEl.dataset) readinessEl.dataset.target = String(readiness);
            readinessEl.textContent = String(readiness);
        } else {
            if (readinessEl.dataset) readinessEl.dataset.target = "";
            readinessEl.textContent = "-";
        }
    }

    const readinessTone = getScoreTone(readiness);
    const readinessRingEl = document.getElementById("readinessRing");
    if (readinessRingEl && readinessRingEl.style) {
        const zHex = hexFromColorToken(readinessTone.hexToken);
        readinessRingEl.style.borderTopColor = zHex;
        readinessRingEl.style.borderRightColor = zHex;
    }

    const readinessBadge = document.getElementById("readinessBadge");
    if (readinessBadge) {
        readinessBadge.classList.remove("tone-pine", "tone-ochre", "tone-oxblood", "tone-fjord");
        readinessBadge.classList.add(readinessTone.cssClass);
        if (readiness === null || (engineRec && engineRec.score === null)) {
            readinessBadge.textContent = "Data Tidak Lengkap";
        } else if (engineRec && engineRec.zone && engineRec.score !== null) {
            readinessBadge.textContent = engineRec.zone.label;
        } else {
            readinessBadge.textContent = readinessTone.label;
        }
    }

    const readinessDateEl = document.getElementById("readinessDate");
    if (readinessDateEl) {
        const displayDate = (dayMetrics && dayMetrics.dateStr) ? dayMetrics.dateStr : activeDate;
        readinessDateEl.textContent = displayDate
            ? `Siklus ${DashboardFormatters.formatDateIndo(displayDate)}`
            : "Menunggu Data Sinkronisasi";
    }

    const liveFageInt = (rolling30 && rolling30.fitnessAge !== null && Number.isFinite(Number(rolling30.fitnessAge)))
        ? Math.round(Number(rolling30.fitnessAge))
        : null;
    const verdictTitleEl = document.getElementById("verdictTitle");
    if (verdictTitleEl) {
        if (days.length === 0) {
            verdictTitleEl.textContent = "Menunggu Data Telemetri Harian Garmin";
        } else if (readiness === null) {
            verdictTitleEl.textContent = "Data Pemulihan Tanggal Terpilih Belum Lengkap";
        } else if (readiness >= 80) {
            verdictTitleEl.textContent = "Kesiapan Optimal, Maksimalkan Stimulus Aerobik & Kekuatan";
        } else if (readiness >= 60) {
            verdictTitleEl.textContent = "Pondasi Kardiovaskular Solid, Fokus Konsistensi Tidur & Zona 2";
        } else {
            verdictTitleEl.textContent = "Energi Pemulihan Menurun, Prioritaskan Tidur & Active Recovery";
        }
    }

    const verdictDescEl = document.getElementById("verdictDesc");
    if (verdictDescEl) {
        if (days.length === 0) {
            verdictDescEl.textContent = "Belum ada catatan riwayat harian yang tersinkronisasi untuk menyusun rekomendasi AI Coach.";
        } else {
            const rhrText = latestRhr !== null && !isNaN(latestRhr) ? `${Math.round(latestRhr)} bpm` : "-";
            const fageText = liveFageInt !== null ? `${liveFageInt} tahun` : "-";
            const sleepText = avgSleepHoursStr !== null ? `${avgSleepHoursStr} jam` : "-";
            const vigText = vMin !== null ? `${vMin} menit/minggu` : "-";
            verdictDescEl.textContent = `Resting Heart Rate tercatat di ${rhrText} dengan Fitness Age ${fageText}. Rata-rata tidur aktual 30 hari berada di ${sleepText} dan intensitas vigorous ${vigText}; jaga konsistensi tidur di atas 7 jam untuk mendongkrak Body Battery pagi.`;
        }
    }

    const simStressHintEl = document.getElementById("simStressAvgHint");
    if (simStressHintEl) {
        const rangeLabel = rolling30 && rolling30.dateRangeLabel ? rolling30.dateRangeLabel : "30 Hari";
        simStressHintEl.textContent = avgStress !== null
            ? `25 (Rata-rata Stres 30 Hari (${rangeLabel}): ${avgStress})`
            : "25 (Rata-rata Stres 30 Hari: -)";
    }

    // Dynamic Diagnostic Cards (single source of truth via getRollingMetrics)
    const diagSleepMetric = document.getElementById("diagSleepMetric");
    if (diagSleepMetric) {
        if (avgSleepScore !== null) {
            const qual = avgSleepScore >= 75 ? "Baik" : (avgSleepScore >= 60 ? "Wajar" : "Kurang/Rendah");
            diagSleepMetric.textContent = `Rata-rata Skor: ${avgSleepScore} (${qual})`;
        } else {
            diagSleepMetric.textContent = "Rata-rata Skor: -";
        }
    }
    const diagSleepAvg = document.getElementById("diagSleepAvg");
    if (diagSleepAvg) {
        diagSleepAvg.textContent = avgSleepHoursStr !== null ? `${avgSleepHoursStr} Jam (Target: 7,5 Jam)` : "-";
    }

    const diagStepsMetric = document.getElementById("diagStepsMetric");
    if (diagStepsMetric) {
        diagStepsMetric.textContent = (minSteps !== null && maxSteps !== null)
            ? `Variansi: ${minSteps.toLocaleString("id-ID")} s/d ${maxSteps.toLocaleString("id-ID")}`
            : "Variansi: -";
    }
    const diagStepsRange = document.getElementById("diagStepsRange");
    if (diagStepsRange) {
        diagStepsRange.textContent = (minSteps !== null && maxSteps !== null)
            ? `${minSteps.toLocaleString("id-ID")} - ${maxSteps.toLocaleString("id-ID")} langkah`
            : "-";
    }
    const diagStepsPeak = document.getElementById("diagStepsPeak");
    if (diagStepsPeak) {
        diagStepsPeak.textContent = maxSteps !== null
            ? `${maxSteps.toLocaleString("id-ID")} langkah${rolling30 && rolling30.maxStepsDate ? ` (${formatDateIndo(rolling30.maxStepsDate)})` : ""}`
            : "-";
    }
    const diagStepsBody = document.getElementById("diagStepsBody");
    if (diagStepsBody && minSteps !== null && maxSteps !== null) {
        diagStepsBody.innerHTML = `Terjadi fluktuasi langkah non-olahraga dalam 90 hari terakhir: hari aktif mencapai hingga <strong>${escapeHtml(maxSteps.toLocaleString("id-ID"))} langkah</strong>, sementara hari rendah turun ke <strong>${escapeHtml(minSteps.toLocaleString("id-ID"))} langkah</strong>. Variasi lebar ini membuat metabolisme basal dan pencapaian target harian kurang konsisten.`;
    }

    const diagVigorousMetric = document.getElementById("diagVigorousMetric");
    if (diagVigorousMetric) {
        diagVigorousMetric.textContent = vMin !== null ? `${vMin} Menit / ${vTarget} Menit` : "-";
    }
    const diagVigorousDays = document.getElementById("diagVigorousDays");
    if (diagVigorousDays) {
        diagVigorousDays.textContent = vDays !== null ? `${vDays} hari (Target: ${vDaysTarget} hari)` : "-";
    }
    const diagVigorousMinutes = document.getElementById("diagVigorousMinutes");
    if (diagVigorousMinutes) {
        diagVigorousMinutes.textContent = vMin !== null ? `${vMin} min (Target: ${vTarget} min)` : "-";
    }
    const diagVigorousBody = document.getElementById("diagVigorousBody");
    if (diagVigorousBody && vMin !== null && vDays !== null) {
        diagVigorousBody.innerHTML = `Data <em>Fitness Age</em> Garmin Anda mencatat rata-rata hari berolahraga intensif <strong>${escapeHtml(vDays)} hari/minggu</strong> dengan total <strong>${escapeHtml(String(vMin))} menit intensif/minggu</strong>. Garmin merekomendasikan minimal <strong>${escapeHtml(String(vDaysTarget))} hari dan ${escapeHtml(String(vTarget))} menit/minggu</strong> untuk mendorong VO2 Max lebih tinggi.`;
    }

    const longestRunKm = rolling30 ? rolling30.longestRunKm : null;
    const avgRunHr = rolling30 ? rolling30.avgRunHr : null;

    const diagRunMetric = document.getElementById("diagRunMetric");
    if (diagRunMetric) {
        diagRunMetric.textContent = avgRunHr !== null ? `Avg HR Lari: ${avgRunHr} BPM` : "Belum ada data lari";
    }
    const diagRunLongest = document.getElementById("diagRunLongest");
    if (diagRunLongest) {
        diagRunLongest.textContent = longestRunKm !== null ? `${DashboardFormatters.formatNumber(longestRunKm, 2)} KM` : "-";
    }
    const diagRunBody = document.getElementById("diagRunBody");
    if (diagRunBody) {
        const longestText = longestRunKm !== null ? `${DashboardFormatters.formatNumber(longestRunKm, 2)} km` : "-";
        const hrText = avgRunHr !== null ? `${avgRunHr} BPM` : "-";
        diagRunBody.innerHTML = `Sesi lari Anda mencatat jarak terpanjang <strong>${escapeHtml(longestText)}</strong> dengan rata-rata HR <strong>${escapeHtml(hrText)}</strong>. Untuk menembus target 5K <span id="diag5kTargetTab2">${escapeHtml(targets.fiveKLabel)}</span> dan menjaga daya tahan, perbanyak porsi lari santai di Zona 2 (&lt; 136 BPM) untuk membangun fondasi aerobik.`;
    }
    const diag5kTargetTab2 = document.getElementById("diag5kTargetTab2");
    if (diag5kTargetTab2) {
        diag5kTargetTab2.textContent = targets.fiveKLabel;
    }

    applyDiagnosticFilter(diagnosticFilterMode);
    syncWeeklyBlueprintUI();
}

function renderPerformanceTab() {
    if (!dashboardData) return;

    const perf = dashboardData.performance_metrics || {};
    const fageDetails = (perf.details && perf.details.fitness_age) ? perf.details.fitness_age : {};
    const comp = fageDetails.components || {};
    const days = Array.isArray(dashboardData.daily_history) ? dashboardData.daily_history : [];
    const latestRhrDay = days.find(d => d && d.resting_hr != null) || null;

    const chronoAge = perf.chronological_age != null
        ? Math.round(Number(perf.chronological_age))
        : (fageDetails.chronologicalAge != null ? Math.round(Number(fageDetails.chronologicalAge)) : null);
    const fageInt = perf.fitness_age != null && Number.isFinite(Number(perf.fitness_age))
        ? Math.round(Number(perf.fitness_age))
        : null;
    const potentialAge = perf.achievable_fitness_age != null
        ? Number(perf.achievable_fitness_age)
        : (fageDetails.achievableFitnessAge != null ? Number(fageDetails.achievableFitnessAge) : null);
    const bmiVal = comp.bmi && comp.bmi.value != null && Number.isFinite(Number(comp.bmi.value))
        ? DashboardFormatters.formatNumber(Number(comp.bmi.value), 1)
        : null;
    const compRhr = comp.rhr && comp.rhr.value != null && Number.isFinite(Number(comp.rhr.value))
        ? Math.round(Number(comp.rhr.value))
        : (latestRhrDay && latestRhrDay.resting_hr != null ? Math.round(Number(latestRhrDay.resting_hr)) : null);

    const fageElem = document.getElementById("perfFitnessAge");
    if (fageElem) {
        cancelCountUpAnimation(fageElem);
        fageElem.textContent = fageInt !== null ? String(fageInt) : "-";
    }
    const headerFage = document.getElementById("headerFitnessAge");
    if (headerFage) {
        headerFage.textContent = fageInt !== null ? `Usia Kebugaran ${fageInt} tahun` : "Usia Kebugaran -";
        syncOverflowMobileControls();
    }

    const vo2Elem = document.getElementById("perfVO2Max");
    if (vo2Elem) {
        cancelCountUpAnimation(vo2Elem);
        vo2Elem.textContent = perf.vo2_max_run != null ? DashboardFormatters.formatNumber(Number(perf.vo2_max_run), 1) : "-";
    }

    const potElem = document.getElementById("perfPotentialAge");
    if (potElem) potElem.textContent = potentialAge !== null ? DashboardFormatters.formatNumber(potentialAge, 1) : "-";

    const potSubEl = document.getElementById("perfPotentialAgeSub");
    if (potSubEl) {
        if (fageInt !== null && potentialAge !== null) {
            const potInt = Math.round(potentialAge);
            if (fageInt <= potInt) {
                potSubEl.textContent = "Tercapai Maksimal";
            } else {
                potSubEl.textContent = `Selisih ${fageInt - potInt} tahun menuju potensi optimal`;
            }
        } else {
            potSubEl.textContent = "Menunggu Data Usia Kebugaran";
        }
    }

    const targets = (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.getPerformanceTargets)
        ? GarminAnalyticsEngine.getPerformanceTargets(dashboardData)
        : { fiveKLabel: "Sub-25 menit" };
    const pred5KTargetEl = document.getElementById("pred5KTarget");
    if (pred5KTargetEl) {
        pred5KTargetEl.textContent = `Target Progresif: ${targets.fiveKLabel}`;
    }

    const heroHeadingEl = document.getElementById("perfHeroHeading") || document.querySelector("#tab-performance .hero-heading");
    if (heroHeadingEl) {
        if (chronoAge !== null && fageInt !== null) {
            const diff = chronoAge - fageInt;
            if (diff > 0) {
                heroHeadingEl.textContent = `${diff} Tahun Lebih Muda dari Usia Asli`;
            } else if (diff === 0) {
                heroHeadingEl.textContent = `Seimbang dengan Usia Kronologis (${chronoAge} Tahun)`;
            } else {
                heroHeadingEl.textContent = `${Math.abs(diff)} Tahun di Atas Usia Kronologis`;
            }
        } else {
            heroHeadingEl.textContent = "Profil Usia Kebugaran Garmin";
        }
    }

    const heroSubEl = document.getElementById("perfHeroSubtext") || document.querySelector("#tab-performance .hero-subtext");
    if (heroSubEl) {
        const cAgeStr = chronoAge !== null ? `${chronoAge} Tahun` : "--";
        const fAgeStr = fageInt !== null ? `${fageInt} Tahun` : "--";
        const bmiStr = bmiVal !== null ? `${escapeHtml(bmiVal)}` : "--";
        const rhrStr = compRhr !== null ? `${compRhr} BPM` : "--";
        heroSubEl.innerHTML = `Usia Kronologis: <strong>${escapeHtml(cAgeStr)}</strong> • Fitness Age: <strong>${escapeHtml(fAgeStr)}</strong> • BMI: <strong>${bmiStr}</strong> • Resting HR: <strong>${escapeHtml(rhrStr)}</strong>. Kebugaran kardio Anda terpantau secara dinamis.`;
    }

    // Race Predictions
    const fmtTime = (sec) => {
        if (!sec) return "--:--";
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = sec % 60;
        return h > 0 ? `${h}:${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}` : `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    const setElText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };

    if (perf.predicted_time_5k_sec) {
        setElText("pred5KTime", fmtTime(perf.predicted_time_5k_sec));
        const paceSec = perf.predicted_time_5k_sec / 5.0;
        setElText("pred5KPace", `Pace Est: ${Math.floor(paceSec/60)}:${Math.floor(paceSec%60).toString().padStart(2,'0')} /km`);
    } else {
        setElText("pred5KTime", "--:--");
        setElText("pred5KPace", "Pace Est: --:-- /km");
    }
    if (perf.predicted_time_10k_sec) {
        setElText("pred10KTime", fmtTime(perf.predicted_time_10k_sec));
        const paceSec = perf.predicted_time_10k_sec / 10.0;
        setElText("pred10KPace", `Pace Est: ${Math.floor(paceSec/60)}:${Math.floor(paceSec%60).toString().padStart(2,'0')} /km`);
    } else {
        setElText("pred10KTime", "--:--");
        setElText("pred10KPace", "Pace Est: --:-- /km");
    }
    if (perf.predicted_time_half_marathon_sec) {
        setElText("predHMTime", fmtTime(perf.predicted_time_half_marathon_sec));
        const paceSec = perf.predicted_time_half_marathon_sec / 21.0975;
        setElText("predHMPace", `Pace Est: ${Math.floor(paceSec/60)}:${Math.floor(paceSec%60).toString().padStart(2,'0')} /km`);
    } else {
        setElText("predHMTime", "--:--");
        setElText("predHMPace", "Pace Est: --:-- /km");
    }
    if (perf.predicted_time_marathon_sec) {
        setElText("predMTime", fmtTime(perf.predicted_time_marathon_sec));
        const paceSec = perf.predicted_time_marathon_sec / 42.195;
        setElText("predMPace", `Pace Est: ${Math.floor(paceSec/60)}:${Math.floor(paceSec%60).toString().padStart(2,'0')} /km`);
    } else {
        setElText("predMTime", "--:--");
        setElText("predMPace", "Pace Est: --:-- /km");
    }

    // PRs Grid
    const prsContainer = document.getElementById("prsGrid");
    const prsList = Array.isArray(dashboardData.personal_records) ? dashboardData.personal_records : [];
    const activityIdsSet = new Set((dashboardData.activities || []).map(a => String(a.activity_id)));
    const computedGoalStreak = (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.computeStepGoalStreak)
        ? GarminAnalyticsEngine.computeStepGoalStreak(days, null, null)
        : { current: 0, longest: 0 };
    if (prsContainer) {
        if (prsList.length === 0) {
            prsContainer.innerHTML = `<div class="section-subtitle">Belum ada catatan Personal Record tersimpan.</div>`;
        } else {
            prsContainer.innerHTML = prsList.map(pr => {
                let displayVal = pr.formatted_value || pr.value;
                let noteSuffix = "";
                const prName = pr.pr_type_name || "";
                if (prName.includes("Streak")) {
                    const apiVal = Math.round(Number(pr.value) || 0);
                    if (prName.includes("Goal Harian") && apiVal === 0 && computedGoalStreak.longest > 0) {
                        displayVal = `${computedGoalStreak.longest} hari`;
                        noteSuffix = "Terhitung 90 hari (Garmin API: 0)";
                    } else {
                        displayVal = apiVal + " hari";
                    }
                } else if (prName.includes("Lari") && !prName.includes("Jarak")) {
                    displayVal = fmtTime(Math.round(pr.value));
                } else if (prName.includes("Jarak")) {
                    displayVal = DashboardFormatters.formatNumber(pr.value / 1000, 2) + " km";
                } else if (prName.includes("Langkah")) {
                    displayVal = Math.round(pr.value).toLocaleString("id-ID") + " langkah";
                } else if (prName.includes("Elevasi")) {
                    displayVal = (pr.value != null && !isNaN(Number(pr.value))) ? Math.round(Number(pr.value)) + " m" : "--";
                }

                const dt = pr.pr_date ? DashboardFormatters.formatDateIndo(pr.pr_date) : "";
                const actIdStr = (pr.activity_id != null && Number(pr.activity_id) > 0) ? String(pr.activity_id) : "";
                const isLinked = Boolean(actIdStr && activityIdsSet.has(actIdStr));
                const clickableAttrs = isLinked
                    ? ` data-activity-id="${escapeHtml(actIdStr)}" role="button" tabindex="0" aria-label="${escapeHtml(`Lihat detail sesi untuk ${pr.pr_type_name || 'Personal Record'}`)}"`
                    : "";
                const actionHintHtml = isLinked
                    ? `<div class="pr-action-hint"><span>Lihat Detail Sesi</span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></div>`
                    : "";
                const extraMeta = noteSuffix ? ` • ${noteSuffix}` : (pr.activity_name ? ` • ${pr.activity_name}` : "");

                return `
                <div class="pr-card${isLinked ? " is-clickable" : ""}"${clickableAttrs}>
                    <div class="pr-title">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.45 1-1 1H7.5"/><path d="M14 14.66V17c0 .55.45 1 1 1h1.5"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>
                        <span>${escapeHtml(prName || "Personal Record")}</span>
                    </div>
                    <div class="pr-value">${escapeHtml(displayVal)}</div>
                    <div class="pr-date">${escapeHtml(dt)}${escapeHtml(extraMeta)}</div>
                    ${actionHintHtml}
                </div>
                `;
            }).join("");
        }

        if (!prsContainer._prClickBound) {
            prsContainer._prClickBound = true;
            prsContainer.addEventListener("click", (e) => {
                const card = e && e.target && typeof e.target.closest === "function"
                    ? e.target.closest(".pr-card[data-activity-id]")
                    : null;
                if (card && card.dataset && card.dataset.activityId) {
                    openActivityModal(card.dataset.activityId);
                }
            });
            prsContainer.addEventListener("keydown", (e) => {
                if (!e || (e.key !== "Enter" && e.key !== " ")) return;
                const card = e.target && typeof e.target.closest === "function"
                    ? e.target.closest(".pr-card[data-activity-id]")
                    : null;
                if (card && card.dataset && card.dataset.activityId) {
                    if (typeof e.preventDefault === "function") e.preventDefault();
                    openActivityModal(card.dataset.activityId);
                }
            });
        }
    }

    // Training Load Matrix & Sport Distribution (M2)
    renderTrainingAnalytics();

    // Badges Grid & Title
    const badgesList = Array.isArray(dashboardData.badges) ? dashboardData.badges : [];
    const totalBadgePts = badgesList.reduce((s, b) => s + (Number(b && b.badge_points) || 0), 0);
    const badgesTitleEl = document.getElementById("badgesSectionTitle");
    if (badgesTitleEl) {
        badgesTitleEl.textContent = badgesList.length > 0
            ? `Koleksi Badge Pencapaian (${badgesList.length} Badge • ${totalBadgePts} Poin)`
            : "Koleksi Badge Pencapaian (0 Badge)";
    }

    const badgesContainer = document.getElementById("badgesGrid");
    if (badgesContainer) {
        if (badgesList.length === 0) {
            badgesContainer.innerHTML = `<div class="section-subtitle">Belum ada badge pencapaian tersimpan.</div>`;
        } else {
            badgesContainer.innerHTML = badgesList.map(b => {
                const dt = b.earned_date ? DashboardFormatters.formatDateIndo(b.earned_date) : "";
                const normalizedName = DashboardFormatters.normalizeBadgeName(b.badge_name || "Achievement");
                return `
                <div class="badge-item badge-card">
                    <div class="badge-top">
                        <span class="badge-title">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/></svg>
                            <span>${escapeHtml(normalizedName)}</span>
                        </span>
                        <span class="badge-pts">+${escapeHtml(b.badge_points || 1)} pt</span>
                    </div>
                    <div class="badge-date">Diraih: ${escapeHtml(dt)}</div>
                </div>
                `;
            }).join("");
        }
    }
}

function formatDateLabel(dateStr) {
    if (!dateStr) return "";
    const parts = dateStr.split("-");
    if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}`;
    }
    return dateStr;
}

// =============================================================================
// R4: CURSOR SPOTLIGHT GLOW & 3D CARD TILT MICRO-INTERACTIONS
// =============================================================================

function setupSpotlightAndTilt() {
    const cards = document.querySelectorAll('.kpi-card, .race-card, .pr-card, .insight-card, .compare-card');
    if (!cards || cards.length === 0) return;

    const isExplicitReduced = typeof document === 'undefined' ||
        !document.documentElement ||
        (document.documentElement.getAttribute && document.documentElement.getAttribute('data-reduced-motion') === 'true');
    const prefersReduced = isExplicitReduced &&
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isTouchOnly = typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(hover: none), (pointer: coarse)').matches;

    cards.forEach(card => {
        if (card._spotlightInitialized) return;
        card._spotlightInitialized = true;

        card.addEventListener('mousemove', (e) => {
            if (isTouchOnly || (e && e.pointerType === 'touch')) return;
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            card.style.setProperty('--mouse-x', `${x}px`);
            card.style.setProperty('--mouse-y', `${y}px`);

            const isDenseCard = card.classList && (card.classList.contains('insight-card') || card.classList.contains('compare-card'));
            if (!prefersReduced && !isDenseCard && rect.width > 0 && rect.height > 0) {
                const px = (x - rect.width / 2) / (rect.width / 2);
                const py = (y - rect.height / 2) / (rect.height / 2);
                const maxTilt = 2;
                const rotX = (-(py * maxTilt)).toFixed(2);
                const rotY = (px * maxTilt).toFixed(2);
                card.style.transform = `perspective(1000px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale3d(1.006, 1.006, 1.006)`;
            }
        });

        card.addEventListener('mouseleave', () => {
            card.style.removeProperty('--mouse-x');
            card.style.removeProperty('--mouse-y');
            card.style.transform = '';
        });
    });
}

// =============================================================================
// R1: INTERACTIVE KPI CARD DRILL-DOWN & GOAL SIMULATOR
// =============================================================================

function formatDateIndo(dateStr) {
    return DashboardFormatters.formatDateIndo(dateStr);
}

function calculateStreaks(history, predicate) {
    if (!history || !Array.isArray(history) || history.length === 0) {
        return { current: 0, longest: 0 };
    }

    // Strict anchor at history[0]: do NOT skip a failed anchor day
    let current = 0;
    if (predicate(history[0])) {
        for (let i = 0; i < history.length; i++) {
            if (predicate(history[i])) {
                current++;
            } else {
                break;
            }
        }
    }

    let longest = 0;
    let temp = 0;
    for (let i = history.length - 1; i >= 0; i--) {
        if (predicate(history[i])) {
            temp++;
            if (temp > longest) longest = temp;
        } else {
            temp = 0;
        }
    }

    return { current, longest };
}

const KPI_CONFIGS = {
    steps: {
        title: "Langkah Harian",
        heading: "Analisis Historis & Simulasi Target Langkah",
        unit: "langkah",
        min: 3000,
        max: 15000,
        step: 500,
        defaultTarget: 5000,
        sliderMinLabel: "3.000",
        sliderMidLabel: "9.000",
        sliderMaxLabel: "15.000",
        targetUnit: "langkah/hari",
        higherIsBetter: true,
        getValue: d => d.total_steps,
        predicate: (d, target) => (d.total_steps || 0) >= target,
        formatVal: v => Math.round(v).toLocaleString("id-ID"),
        findPB: (history) => {
            let maxSteps = 0;
            let maxDate = "";
            history.forEach(d => {
                if (d.total_steps && d.total_steps > maxSteps) {
                    maxSteps = d.total_steps;
                    maxDate = d.calendar_date;
                }
            });
            return {
                val: maxSteps || 11200,
                date: maxDate ? formatDateIndo(maxDate) : "29 Agu 2026",
                label: "Rekor Terbaik (PB)"
            };
        }
    },
    body_battery: {
        title: "Body Battery",
        heading: "Analisis Historis & Simulasi Target Body Battery",
        unit: "poin",
        min: 50,
        max: 95,
        step: 5,
        defaultTarget: 75,
        sliderMinLabel: "50",
        sliderMidLabel: "75",
        sliderMaxLabel: "95",
        targetUnit: "poin",
        higherIsBetter: true,
        getValue: d => (d.body_battery_max !== null && d.body_battery_max !== undefined) ? d.body_battery_max : d.body_battery_latest,
        predicate: (d, target) => (((d.body_battery_max !== null && d.body_battery_max !== undefined) ? d.body_battery_max : d.body_battery_latest) || 0) >= target,
        formatVal: v => String(Math.round(v)),
        findPB: (history) => {
            let maxBB = 0;
            let maxDate = "";
            history.forEach(d => {
                const val = (d.body_battery_max !== null && d.body_battery_max !== undefined) ? d.body_battery_max : d.body_battery_latest;
                if (val && val > maxBB) {
                    maxBB = val;
                    maxDate = d.calendar_date;
                }
            });
            return {
                val: maxBB || 85,
                date: maxDate ? formatDateIndo(maxDate) : "07 Okt 2026",
                label: "Puncak Tertinggi"
            };
        }
    },
    sleep: {
        title: "Kualitas Tidur",
        heading: "Analisis Historis & Simulasi Target Skor Tidur",
        unit: "skor",
        min: 50,
        max: 95,
        step: 5,
        defaultTarget: 70,
        sliderMinLabel: "50",
        sliderMidLabel: "70",
        sliderMaxLabel: "95",
        targetUnit: "skor",
        higherIsBetter: true,
        getValue: d => d.sleep_score,
        predicate: (d, target) => d.sleep_score !== null && d.sleep_score !== undefined && d.sleep_score >= target,
        formatVal: v => String(Math.round(v)),
        findPB: (history) => {
            let maxSleep = 0;
            let maxDate = "";
            history.forEach(d => {
                if (d.sleep_score && d.sleep_score > maxSleep) {
                    maxSleep = d.sleep_score;
                    maxDate = d.calendar_date;
                }
            });
            return {
                val: maxSleep || 80,
                date: maxDate ? formatDateIndo(maxDate) : "12 Sep 2026",
                label: "Skor Tidur Tertinggi"
            };
        }
    },
    rhr: {
        title: "Resting Heart Rate",
        heading: "Analisis Historis & Simulasi Target Resting HR",
        unit: "bpm",
        min: 45,
        max: 65,
        step: 1,
        defaultTarget: 55,
        sliderMinLabel: "45",
        sliderMidLabel: "55",
        sliderMaxLabel: "65",
        targetUnit: "bpm",
        higherIsBetter: false,
        getValue: d => d.resting_hr,
        predicate: (d, target) => d.resting_hr !== null && d.resting_hr !== undefined && d.resting_hr <= target,
        formatVal: v => String(Math.round(v)),
        findPB: (history) => {
            let minRHR = 999;
            let minDate = "";
            history.forEach(d => {
                if (d.resting_hr && d.resting_hr < minRHR) {
                    minRHR = d.resting_hr;
                    minDate = d.calendar_date;
                }
            });
            return {
                val: minRHR < 999 ? minRHR : 48,
                date: minDate ? formatDateIndo(minDate) : "04 Agu 2026",
                label: "RHR Terendah (Optimal)"
            };
        }
    }
};

function setupKpiDrilldown() {
    const kpiCards = document.querySelectorAll(".kpi-card[data-kpi-type]");
    kpiCards.forEach(card => {
        card.addEventListener("click", () => {
            const kpiType = card.dataset.kpiType;
            if (activeKpiType === kpiType) {
                closeKpiDrilldown();
            } else {
                openKpiDrilldown(kpiType);
            }
        });

        card.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                const kpiType = card.dataset.kpiType;
                if (activeKpiType === kpiType) {
                    closeKpiDrilldown();
                } else {
                    openKpiDrilldown(kpiType);
                }
            }
        });
    });

    const closeBtn = document.getElementById("kpiDrilldownCloseBtn");
    if (closeBtn) {
        closeBtn.addEventListener("click", () => {
            closeKpiDrilldown();
        });
    }

    const slider = document.getElementById("kpiGoalSlider");
    if (slider) {
        slider.addEventListener("input", (e) => {
            if (activeKpiType) {
                updateKpiSimulator(activeKpiType, e.target.value);
            }
        });
    }
}

function openKpiDrilldown(type, scrollTo = true) {
    const config = KPI_CONFIGS[type];
    if (!config) return;

    activeKpiType = type;
    const panel = document.getElementById("kpiDrilldownPanel");
    if (!panel) return;

    // Update active class & aria-expanded on cards
    document.querySelectorAll(".kpi-card[data-kpi-type]").forEach(c => {
        const isActive = c.dataset.kpiType === type;
        c.classList.toggle("is-active-drilldown", isActive);
        c.setAttribute("aria-expanded", isActive ? "true" : "false");
    });

    panel.style.display = "flex";

    // Set Header
    const tagEl = document.getElementById("drilldownMetricTag");
    if (tagEl) tagEl.textContent = config.title;
    const headingEl = document.getElementById("drilldownHeading");
    if (headingEl) headingEl.textContent = config.heading;

    const history = (dashboardData && dashboardData.daily_history) ? dashboardData.daily_history : [];
    const activeDate = getActiveCycleDate();
    const w7Chrono = getWindowSliceEndingAt(history, 7, activeDate);
    const w30Chrono = getWindowSliceEndingAt(history, 30, activeDate);
    const anchoredDesc = activeDate
        ? (() => {
            const idx = history.findIndex(d => d && d.calendar_date === activeDate);
            return idx >= 0 ? history.slice(idx) : history;
        })()
        : history;

    // Calculate 7-day average (anchored to activeDate)
    const vals7 = w7Chrono.map(config.getValue).filter(v => v !== null && v !== undefined && !isNaN(v));
    const avg7 = vals7.length > 0 ? (vals7.reduce((s, v) => s + v, 0) / vals7.length) : 0;

    // Calculate 30-day average (anchored to activeDate)
    const vals30 = w30Chrono.map(config.getValue).filter(v => v !== null && v !== undefined && !isNaN(v));
    const avg30 = vals30.length > 0 ? (vals30.reduce((s, v) => s + v, 0) / vals30.length) : 0;

    // Delta calculation
    const deltaPct = avg30 > 0 ? ((avg7 - avg30) / avg30) * 100 : 0;
    const sign = deltaPct >= 0 ? "+" : "";
    const deltaFormatted = `${sign}${DashboardFormatters.formatNumber(deltaPct, 1)}%`;

    // Explicit date ranges on 7-day & 30-day summaries
    const range7Str = (w7Chrono.length > 0 && w7Chrono[0].calendar_date && w7Chrono[w7Chrono.length - 1].calendar_date)
        ? DashboardFormatters.formatDateRangeIndo(w7Chrono[0].calendar_date, w7Chrono[w7Chrono.length - 1].calendar_date)
        : "7 hari";
    const range30Str = (w30Chrono.length > 0 && w30Chrono[0].calendar_date && w30Chrono[w30Chrono.length - 1].calendar_date)
        ? DashboardFormatters.formatDateRangeIndo(w30Chrono[0].calendar_date, w30Chrono[w30Chrono.length - 1].calendar_date)
        : "30 hari";

    // Populate Stats Cards
    const avg7El = document.getElementById("kpiAvg7");
    const avg7UnitEl = document.getElementById("kpiAvg7Unit");
    const avg7SubEl = document.getElementById("kpiAvg7Sub");
    if (avg7El) avg7El.textContent = config.formatVal(avg7);
    if (avg7UnitEl) avg7UnitEl.textContent = config.unit;
    if (avg7SubEl) avg7SubEl.textContent = `Rentang ${range7Str}`;

    const avg30El = document.getElementById("kpiAvg30");
    const avg30UnitEl = document.getElementById("kpiAvg30Unit");
    const deltaEl = document.getElementById("kpiAvgDelta");
    const deltaDescEl = document.getElementById("kpiAvgDeltaDesc");
    if (avg30El) avg30El.textContent = config.formatVal(avg30);
    if (avg30UnitEl) avg30UnitEl.textContent = config.unit;
    if (deltaEl) {
        deltaEl.textContent = deltaFormatted;
        const isGood = config.higherIsBetter ? (deltaPct >= 0) : (deltaPct <= 0);
        deltaEl.className = `drilldown-delta-badge ${isGood ? 'badge-up' : 'badge-down'}`;
    }
    if (deltaDescEl) deltaDescEl.textContent = `dibanding rata-rata 30 hari (${range30Str})`;

    // Personal Best
    const pb = config.findPB(history);
    const pbLabelEl = document.getElementById("kpiBestLabel");
    const pbValEl = document.getElementById("kpiPersonalBest");
    const pbUnitEl = document.getElementById("kpiPersonalBestUnit");
    const pbDateEl = document.getElementById("kpiPersonalBestDate");
    if (pbLabelEl) pbLabelEl.textContent = pb.label;
    if (pbValEl) pbValEl.textContent = config.formatVal(pb.val);
    if (pbUnitEl) pbUnitEl.textContent = config.unit;
    if (pbDateEl) pbDateEl.textContent = pb.date;

    // Streaks (unified computeStepGoalStreak for steps; strict anchor for others)
    const anchorDate = activeDate || (history[0] && history[0].calendar_date ? history[0].calendar_date : null);
    const streaks = (type === "steps" && typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.computeStepGoalStreak)
        ? GarminAnalyticsEngine.computeStepGoalStreak(history, null, anchorDate)
        : calculateStreaks(anchoredDesc, d => config.predicate(d, config.defaultTarget));
    const streakLabelEl = document.getElementById("kpiStreakLabel");
    if (streakLabelEl) {
        streakLabelEl.textContent = type === "steps" ? "Streak Goal Harian" : "Streak Target";
    }
    const curStreakEl = document.getElementById("kpiCurrentStreak");
    const longStreakEl = document.getElementById("kpiLongestStreak");
    if (curStreakEl) curStreakEl.textContent = streaks.current;
    if (longStreakEl) longStreakEl.textContent = streaks.longest;

    // Slider setup
    const slider = document.getElementById("kpiGoalSlider");
    if (slider) {
        slider.min = config.min;
        slider.max = config.max;
        slider.step = config.step;
        const activeRow = anchoredDesc[0] || history[0] || {};
        const initVal = (type === "steps" && activeRow.step_goal) ? activeRow.step_goal : config.defaultTarget;
        slider.value = initVal;
        currentKpiTargetVal = initVal;

        const minLbl = document.getElementById("kpiSliderMinLabel");
        const midLbl = document.getElementById("kpiSliderMidLabel");
        const maxLbl = document.getElementById("kpiSliderMaxLabel");
        if (minLbl) minLbl.textContent = config.sliderMinLabel;
        if (midLbl) midLbl.textContent = config.sliderMidLabel;
        if (maxLbl) maxLbl.textContent = config.sliderMaxLabel;

        const targetUnitEl = document.getElementById("kpiSimulatedTargetUnit");
        if (targetUnitEl) targetUnitEl.textContent = config.targetUnit;

        updateKpiSimulator(type, initVal, false);
    }

    if (scrollTo && typeof panel.scrollIntoView === "function") {
        panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
}

function closeKpiDrilldown() {
    activeKpiType = null;
    const panel = document.getElementById("kpiDrilldownPanel");
    if (panel) panel.style.display = "none";
    document.querySelectorAll(".kpi-card[data-kpi-type]").forEach(c => {
        c.classList.remove("is-active-drilldown");
        c.setAttribute("aria-expanded", "false");
    });
}

function updateKpiSimulator(type, targetVal, isUserSimulation = true) {
    const config = KPI_CONFIGS[type];
    if (!config) return;

    const numTarget = Number(targetVal);
    currentKpiTargetVal = numTarget;

    const targetDisplayEl = document.getElementById("kpiSimulatedTargetVal");
    if (targetDisplayEl) {
        targetDisplayEl.textContent = config.formatVal(numTarget);
    }

    const history = (dashboardData && dashboardData.daily_history) ? dashboardData.daily_history : [];
    const activeDate = getActiveCycleDate();
    const subHistory = getWindowSliceEndingAt(history, 30, activeDate);
    const N = subHistory.length;
    const hits = subHistory.filter(d => config.predicate(d, numTarget)).length;
    const hitPct = N > 0 ? Math.round((hits / N) * 100) : 0;

    const hitRateEl = document.getElementById("kpiSimulatedHitRate");
    if (hitRateEl) {
        hitRateEl.textContent = `${hits} / ${N} hari (${hitPct}%)`;
    }

    // Active cycle day's live progress
    const latestDay = (activeDate ? history.find(d => d && d.calendar_date === activeDate) : null) || history[0] || {};
    let todayVal = config.getValue(latestDay);
    if (todayVal === null || todayVal === undefined || isNaN(todayVal)) {
        todayVal = 0;
    }

    let progressPct = 0;
    if (config.higherIsBetter) {
        progressPct = numTarget > 0 ? Math.min(100, Math.round((todayVal / numTarget) * 100)) : 0;
    } else {
        // Lower is better (Resting HR)
        if (todayVal <= numTarget && todayVal > 0) {
            progressPct = 100;
        } else if (todayVal > 0) {
            progressPct = Math.min(100, Math.max(0, Math.round((numTarget / todayVal) * 100)));
        } else {
            progressPct = 0;
        }
    }

    const todayProgEl = document.getElementById("kpiSimTodayProgress");
    if (todayProgEl) todayProgEl.textContent = `${progressPct}%`;

    const todayRatioEl = document.getElementById("kpiSimTodayRatio");
    if (todayRatioEl) {
        todayRatioEl.textContent = `(${config.formatVal(todayVal)} / ${config.formatVal(numTarget)})`;
    }

    const progFillEl = document.getElementById("kpiSimulatedProgressFill");
    if (progFillEl) {
        progFillEl.style.width = `${progressPct}%`;
    }

    // Dynamic streak update when slider changes (distinguish daily goal vs simulated target)
    const anchoredDesc = activeDate
        ? (() => {
            const idx = history.findIndex(d => d && d.calendar_date === activeDate);
            return idx >= 0 ? history.slice(idx) : history;
        })()
        : history;
    const anchorDate = activeDate || (history[0] && history[0].calendar_date ? history[0].calendar_date : null);
    const streaks = (type === "steps" && typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.computeStepGoalStreak)
        ? GarminAnalyticsEngine.computeStepGoalStreak(history, isUserSimulation ? numTarget : null, anchorDate)
        : calculateStreaks(anchoredDesc, d => config.predicate(d, numTarget));
    const streakLabelEl = document.getElementById("kpiStreakLabel");
    if (streakLabelEl) {
        streakLabelEl.textContent = type === "steps"
            ? (isUserSimulation ? "Streak Target Simulasi" : "Streak Goal Harian")
            : "Streak Target";
    }
    const curStreakEl = document.getElementById("kpiCurrentStreak");
    const longStreakEl = document.getElementById("kpiLongestStreak");
    if (curStreakEl) curStreakEl.textContent = streaks.current;
    if (longStreakEl) longStreakEl.textContent = streaks.longest;

    // Editorial verdict note
    const verdictEl = document.getElementById("kpiSimVerdict");
    if (verdictEl) {
        if (config.higherIsBetter) {
            verdictEl.textContent = `Meningkatkan target ke ${config.formatVal(numTarget)} ${config.unit} akan menuntut konsistensi ${hitPct}% berdasarkan riwayat 30 hari Anda.`;
        } else {
            verdictEl.textContent = `Target Resting HR <= ${numTarget} bpm tercapai pada ${hitPct}% hari dalam 30 hari terakhir. Pertahankan manajemen stres dan pemulihan optimal.`;
        }
    }
}

// =============================================================================
// R2: WORKOUT SEARCH, SORT & HEAD-TO-HEAD COMPARE
// =============================================================================

const SPORT_SYNONYMS = {
    running: ["lari", "running", "jogging", "run", "maraton", "sprin"],
    cycling: ["sepeda", "cycling", "bike", "gowes", "sepedaan"],
    strength_training: ["strength", "latihan beban", "beban", "gym", "angkat", "workout"],
    walking: ["jalan", "jalan kaki", "walking", "walk"],
    paddelball: ["padel", "paddle", "paddelball", "raket"],
    tennis_v2: ["tenis", "tennis", "tennis_v2", "raket"],
    breathwork: ["breathwork", "pernapasan", "napas", "relaksasi"]
};

function activityMatchesSearch(a, rawQuery) {
    if (!rawQuery) return true;
    const q = rawQuery.trim().toLowerCase();
    if (!q) return true;

    if (a.activity_name && a.activity_name.toLowerCase().includes(q)) return true;

    const typeKey = (a.activity_type || "").toLowerCase();
    if (typeKey.includes(q)) return true;
    const synList = SPORT_SYNONYMS[typeKey] || [];
    if (synList.some(s => s.includes(q) || q.includes(s))) return true;

    if (a.calendar_date && a.calendar_date.includes(q)) return true;
    if (a.start_time_local && a.start_time_local.toLowerCase().includes(q)) return true;
    if (a.location_name && a.location_name.toLowerCase().includes(q)) return true;

    return false;
}

function sortActivities(list, sortKey) {
    const copy = [...list];
    switch (sortKey) {
        case "strain":
            return copy.sort((a, b) => {
                const hz = dashboardData ? dashboardData.hr_zones_profile : null;
                const sA = (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.computeActivityStrainSummary)
                    ? GarminAnalyticsEngine.computeActivityStrainSummary(a, null, hz).sessionStrain : 0;
                const sB = (typeof GarminAnalyticsEngine !== "undefined" && GarminAnalyticsEngine.computeActivityStrainSummary)
                    ? GarminAnalyticsEngine.computeActivityStrainSummary(b, null, hz).sessionStrain : 0;
                if (sB !== sA) return sB - sA;
                return (b.start_time_local || b.calendar_date || "").localeCompare(a.start_time_local || a.calendar_date || "");
            });
        case "distance":
            return copy.sort((a, b) => {
                const dA = Number(a.distance_m) || 0;
                const dB = Number(b.distance_m) || 0;
                if (dB !== dA) return dB - dA;
                return (b.start_time_local || b.calendar_date || "").localeCompare(a.start_time_local || a.calendar_date || "");
            });
        case "calories":
            return copy.sort((a, b) => {
                const cA = Number(a.calories) || 0;
                const cB = Number(b.calories) || 0;
                if (cB !== cA) return cB - cA;
                return (b.start_time_local || b.calendar_date || "").localeCompare(a.start_time_local || a.calendar_date || "");
            });
        case "hr":
            return copy.sort((a, b) => {
                const hrA = Number(a.max_hr) || Number(a.avg_hr) || 0;
                const hrB = Number(b.max_hr) || Number(b.avg_hr) || 0;
                if (hrB !== hrA) return hrB - hrA;
                return (b.start_time_local || b.calendar_date || "").localeCompare(a.start_time_local || a.calendar_date || "");
            });
        case "duration":
            return copy.sort((a, b) => {
                const durA = Number(a.duration_sec) || 0;
                const durB = Number(b.duration_sec) || 0;
                if (durB !== durA) return durB - durA;
                return (b.start_time_local || b.calendar_date || "").localeCompare(a.start_time_local || a.calendar_date || "");
            });
        case "newest":
        default:
            return copy.sort((a, b) => {
                const tA = a.start_time_local || a.calendar_date || "";
                const tB = b.start_time_local || b.calendar_date || "";
                const cmp = tB.localeCompare(tA);
                if (cmp !== 0) return cmp;
                return (Number(b.activity_id) || 0) - (Number(a.activity_id) || 0);
            });
    }
}

function setupActivityToolbar() {
    const searchInput = document.getElementById("activitySearchInput");
    const clearBtn = document.getElementById("activitySearchClearBtn");
    const sortSelect = document.getElementById("activitySortSelect");
    const clearCompareBtn = document.getElementById("activityClearCompareBtn");

    if (searchInput) {
        searchInput.addEventListener("input", (e) => {
            currentActivitySearch = e.target.value.trim();
            activitiesDisplayLimit = 30;
            if (clearBtn) {
                clearBtn.style.display = currentActivitySearch ? "flex" : "none";
            }
            renderActivities();
        });
    }

    if (clearBtn) {
        clearBtn.addEventListener("click", () => {
            if (searchInput) searchInput.value = "";
            currentActivitySearch = "";
            activitiesDisplayLimit = 30;
            clearBtn.style.display = "none";
            renderActivities();
            if (searchInput) searchInput.focus();
        });
    }

    if (sortSelect) {
        sortSelect.addEventListener("change", (e) => {
            currentActivitySort = e.target.value;
            activitiesDisplayLimit = 30;
            renderActivities();
        });
    }

    if (clearCompareBtn) {
        clearCompareBtn.addEventListener("click", () => {
            selectedCompareActivityIds = [];
            updateCompareToolbarStatus();
            renderComparePanel();
            renderActivities();
        });
    }
}

function toggleCompareActivity(activityId) {
    const strId = String(activityId);
    const idx = selectedCompareActivityIds.indexOf(strId);
    if (idx >= 0) {
        selectedCompareActivityIds.splice(idx, 1);
    } else {
        if (selectedCompareActivityIds.length >= 2) {
            selectedCompareActivityIds.shift();
        }
        selectedCompareActivityIds.push(strId);
    }

    updateCompareToolbarStatus();
    renderComparePanel();
    renderActivities();
}

function updateCompareToolbarStatus() {
    const count = selectedCompareActivityIds.length;
    const textEl = document.getElementById("compareCounterText");
    if (textEl) {
        textEl.textContent = `Bandingkan: ${count}/2`;
    }
    const clearBtn = document.getElementById("activityClearCompareBtn");
    if (clearBtn) {
        clearBtn.style.display = count > 0 ? "inline-block" : "none";
    }
}

function renderComparePanel() {
    const panel = document.getElementById("activityComparePanel");
    if (!panel) return;

    if (selectedCompareActivityIds.length < 2) {
        panel.style.display = "none";
        panel.innerHTML = "";
        return;
    }

    if (!dashboardData || !dashboardData.activities) return;

    const act1 = dashboardData.activities.find(a => String(a.activity_id) === selectedCompareActivityIds[0]);
    const act2 = dashboardData.activities.find(a => String(a.activity_id) === selectedCompareActivityIds[1]);

    if (!act1 || !act2) return;

    const typeLabels = ACTIVITY_TYPE_LABELS;

    const type1 = typeLabels[act1.activity_type] || act1.activity_type;
    const type2 = typeLabels[act2.activity_type] || act2.activity_type;

    const dist1 = (act1.distance_m || 0) / 1000;
    const dist2 = (act2.distance_m || 0) / 1000;
    const deltaDist = dist1 - dist2;

    const dur1 = act1.duration_sec || 0;
    const dur2 = act2.duration_sec || 0;
    const deltaDur = dur1 - dur2;

    const pace1 = act1.avg_pace_sec_km || 0;
    const pace2 = act2.avg_pace_sec_km || 0;

    const avgHr1 = act1.avg_hr || 0;
    const avgHr2 = act2.avg_hr || 0;

    const maxHr1 = act1.max_hr || 0;
    const maxHr2 = act2.max_hr || 0;

    const cal1 = Math.round(act1.calories || 0);
    const cal2 = Math.round(act2.calories || 0);

    const aero1 = Number(act1.aerobic_training_effect) || 0;
    const aero2 = Number(act2.aerobic_training_effect) || 0;

    const anaero1 = Number(act1.anaerobic_training_effect) || 0;
    const anaero2 = Number(act2.anaerobic_training_effect) || 0;

    const metrics = [
        {
            name: "Jarak Tempuh",
            val1Str: dist1 > 0 ? `${DashboardFormatters.formatNumber(dist1, 2)} km` : "--",
            val2Str: dist2 > 0 ? `${DashboardFormatters.formatNumber(dist2, 2)} km` : "--",
            deltaStr: Math.abs(deltaDist) > 0.01 ? `${deltaDist > 0 ? '+' : ''}${DashboardFormatters.formatNumber(deltaDist, 2)} km` : "0,00 km (Seri)",
            winner: Math.abs(deltaDist) <= 0.01 ? 0 : (deltaDist > 0 ? 1 : 2)
        },
        {
            name: "Durasi Latihan",
            val1Str: formatRaceTime(dur1),
            val2Str: formatRaceTime(dur2),
            deltaStr: Math.abs(deltaDur) > 1 ? `${deltaDur > 0 ? '+' : ''}${formatRaceTime(Math.abs(deltaDur))}` : "00:00 (Seri)",
            winner: Math.abs(deltaDur) <= 1 ? 0 : (deltaDur > 0 ? 1 : 2)
        },
        {
            name: "Pace / Laju",
            val1Str: pace1 > 0 ? formatPacePerKm(pace1) : (act1.avg_speed_mps ? `${DashboardFormatters.formatNumber(act1.avg_speed_mps * 3.6, 1)} km/j` : "--"),
            val2Str: pace2 > 0 ? formatPacePerKm(pace2) : (act2.avg_speed_mps ? `${DashboardFormatters.formatNumber(act2.avg_speed_mps * 3.6, 1)} km/j` : "--"),
            deltaStr: (pace1 > 0 && pace2 > 0) ? `${Math.abs(Math.round(pace1 - pace2))} dtk/km ${pace1 < pace2 ? 'lebih cepat' : (pace1 > pace2 ? 'lebih lambat' : '(Seri)')}` : "--",
            winner: (pace1 > 0 && pace2 > 0) ? (pace1 === pace2 ? 0 : (pace1 < pace2 ? 1 : 2)) : 0
        },
        {
            name: "Rata-rata Heart Rate",
            val1Str: avgHr1 > 0 ? `${avgHr1} bpm` : "--",
            val2Str: avgHr2 > 0 ? `${avgHr2} bpm` : "--",
            deltaStr: (avgHr1 > 0 && avgHr2 > 0) ? `${avgHr1 - avgHr2 > 0 ? '+' : ''}${avgHr1 - avgHr2} bpm` : "--",
            winner: (avgHr1 > 0 && avgHr2 > 0) ? (avgHr1 === avgHr2 ? 0 : (avgHr1 < avgHr2 ? 1 : 2)) : 0
        },
        {
            name: "Maksimum Heart Rate",
            val1Str: maxHr1 > 0 ? `${maxHr1} bpm` : "--",
            val2Str: maxHr2 > 0 ? `${maxHr2} bpm` : "--",
            deltaStr: (maxHr1 > 0 && maxHr2 > 0) ? `${maxHr1 - maxHr2 > 0 ? '+' : ''}${maxHr1 - maxHr2} bpm` : "--",
            winner: (maxHr1 > 0 && maxHr2 > 0) ? (maxHr1 === maxHr2 ? 0 : (maxHr1 > maxHr2 ? 1 : 2)) : 0
        },
        {
            name: "Kalori Terbakar",
            val1Str: `${cal1} kcal`,
            val2Str: `${cal2} kcal`,
            deltaStr: `${cal1 - cal2 > 0 ? '+' : ''}${cal1 - cal2} kcal`,
            winner: cal1 === cal2 ? 0 : (cal1 > cal2 ? 1 : 2)
        },
        {
            name: "Aerobic Training Effect",
            val1Str: DashboardFormatters.formatNumber(aero1, 1),
            val2Str: DashboardFormatters.formatNumber(aero2, 1),
            deltaStr: `${aero1 - aero2 > 0 ? '+' : ''}${DashboardFormatters.formatNumber(aero1 - aero2, 1)} poin`,
            winner: aero1 === aero2 ? 0 : (aero1 > aero2 ? 1 : 2)
        },
        {
            name: "Anaerobic Training Effect",
            val1Str: DashboardFormatters.formatNumber(anaero1, 1),
            val2Str: DashboardFormatters.formatNumber(anaero2, 1),
            deltaStr: `${anaero1 - anaero2 > 0 ? '+' : ''}${DashboardFormatters.formatNumber(anaero1 - anaero2, 1)} poin`,
            winner: anaero1 === anaero2 ? 0 : (anaero1 > anaero2 ? 1 : 2)
        }
    ];

    let wins1 = 0;
    let wins2 = 0;
    metrics.forEach(m => {
        if (m.winner === 1) wins1++;
        else if (m.winner === 2) wins2++;
    });

    const summaryText1 = wins1 > wins2 ? `Unggul ${wins1} dari 8 parameter` : (wins1 === wins2 ? "Imbang" : `${wins1} parameter`);
    const summaryText2 = wins2 > wins1 ? `Unggul ${wins2} dari 8 parameter` : (wins1 === wins2 ? "Imbang" : `${wins2} parameter`);

    const tableRows = metrics.map(m => {
        const cls1 = m.winner === 1 ? ' class="cell-winner"' : '';
        const cls2 = m.winner === 2 ? ' class="cell-winner"' : '';
        const badgeClass = m.winner === 1 ? 'win-a' : (m.winner === 2 ? 'win-b' : 'tie');
        const verdictText = m.winner === 1 ? 'Sesi 1 Unggul' : (m.winner === 2 ? 'Sesi 2 Unggul' : 'Seri');
        return `
        <tr>
            <td class="td-metric"><strong>${escapeHtml(m.name)}</strong></td>
            <td${cls1}>${escapeHtml(m.val1Str)}</td>
            <td class="td-delta"><span class="delta-badge ${badgeClass}">${escapeHtml(m.deltaStr)}</span></td>
            <td${cls2}>${escapeHtml(m.val2Str)}</td>
            <td class="td-verdict">${escapeHtml(verdictText)}</td>
        </tr>
        `;
    }).join("");

    const safeType1 = escapeHtml(type1);
    const safeType2 = escapeHtml(type2);
    const safeName1 = escapeHtml(act1.activity_name || "Aktivitas 1");
    const safeName2 = escapeHtml(act2.activity_name || "Aktivitas 2");
    const safeDate1 = escapeHtml(formatActivityDateTime(act1.start_time_local, act1.calendar_date));
    const safeDate2 = escapeHtml(formatActivityDateTime(act2.start_time_local, act2.calendar_date));
    const safeThName1 = escapeHtml(act1.activity_name || "Sesi 1");
    const safeThName2 = escapeHtml(act2.activity_name || "Sesi 2");

    panel.innerHTML = `
        <div class="compare-header">
            <div class="compare-title-group">
                <span class="compare-tag">Head-to-Head Analytics</span>
                <h3 class="compare-title">Komparasi Dua Sesi Latihan</h3>
            </div>
            <button type="button" class="compare-close-btn" id="comparePanelCloseBtn" aria-label="Tutup komparasi" title="Tutup komparasi">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
            </button>
        </div>

        <div class="compare-cards-row">
            <div class="compare-card compare-card-1">
                <div class="c-card-badge"><span>${safeType1}</span></div>
                <h4 class="c-card-name">${safeName1}</h4>
                <div class="c-card-date">${safeDate1}</div>
                <div class="c-card-summary-score">${escapeHtml(summaryText1)}</div>
            </div>

            <div class="compare-vs-badge">
                <span>VS</span>
            </div>

            <div class="compare-card compare-card-2">
                <div class="c-card-badge"><span>${safeType2}</span></div>
                <h4 class="c-card-name">${safeName2}</h4>
                <div class="c-card-date">${safeDate2}</div>
                <div class="c-card-summary-score">${escapeHtml(summaryText2)}</div>
            </div>
        </div>

        <div class="compare-table-wrapper">
            <table class="compare-table" aria-label="Tabel perbandingan metrik latihan">
                <thead>
                    <tr>
                        <th class="th-metric">Metrik</th>
                        <th class="th-act1">${safeThName1}</th>
                        <th class="th-delta">Selisih (Delta)</th>
                        <th class="th-act2">${safeThName2}</th>
                        <th class="th-verdict">Keunggulan</th>
                    </tr>
                </thead>
                <tbody>
                    ${tableRows}
                </tbody>
            </table>
        </div>
    `;

    panel.style.display = "flex";

    const closeBtn = document.getElementById("comparePanelCloseBtn");
    if (closeBtn) {
        closeBtn.addEventListener("click", () => {
            selectedCompareActivityIds = [];
            updateCompareToolbarStatus();
            renderComparePanel();
            renderActivities();
        });
    }
}

// =============================================================================
// R3: WHAT-IF RECOVERY SIMULATOR & RACE PACE SPLIT CALCULATOR
// =============================================================================

function setupWhatIfSimulator() {
    const sleepSlider = document.getElementById("simSleepHoursSlider");
    const stressSlider = document.getElementById("simStressSlider");

    if (sleepSlider) {
        sleepSlider.addEventListener("input", () => {
            const valEl = document.getElementById("simSleepHoursVal");
            if (valEl) valEl.textContent = `${DashboardFormatters.formatNumber(parseFloat(sleepSlider.value), 1)} Jam`;
            recalculateWhatIfSimulator();
        });
    }

    if (stressSlider) {
        stressSlider.addEventListener("input", () => {
            const valEl = document.getElementById("simStressVal");
            const s = parseInt(stressSlider.value, 10);
            let sText = "Rendah";
            if (s >= 50) sText = "Tinggi";
            else if (s >= 30) sText = "Sedang";
            if (valEl) valEl.textContent = `${s} (${sText})`;
            recalculateWhatIfSimulator();
        });
    }

    recalculateWhatIfSimulator();
}

function recalculateWhatIfSimulator() {
    const sleepSlider = document.getElementById("simSleepHoursSlider");
    const stressSlider = document.getElementById("simStressSlider");
    if (!sleepSlider || !stressSlider) return;

    const sleepHours = parseFloat(sleepSlider.value) || 7.5;
    const stress = parseInt(stressSlider.value, 10) || 25;

    const rechargeRate = Math.max(5.0, Math.min(12.0, 12.0 - 0.075 * stress));
    const projectedBB = Math.min(100, Math.max(10, Math.round(18 + sleepHours * rechargeRate)));
    const sleepScore = Math.min(100, Math.max(25, Math.round(15 + sleepHours * 9.5 - stress * 0.22)));
    const stressInv = Math.max(0, 100 - stress);
    const projectedReadiness = Math.min(100, Math.max(15, Math.round(0.45 * sleepScore + 0.35 * projectedBB + 0.20 * stressInv)));

    const bbValEl = document.getElementById("simProjectedBB");
    if (bbValEl) bbValEl.textContent = projectedBB;
    const bbBarEl = document.getElementById("simBBProgressBar");
    if (bbBarEl) bbBarEl.style.width = `${projectedBB}%`;
    const bbDescEl = document.getElementById("simBBDescription");
    if (bbDescEl) {
        const chargedPts = Math.max(0, projectedBB - 18);
        bbDescEl.textContent = `Pengisian energi +${chargedPts} poin (laju ${DashboardFormatters.formatNumber(rechargeRate, 1)} pt/jam). ${projectedBB >= 80 ? 'Cadangan melimpah untuk aktivitas penuh.' : (projectedBB >= 60 ? 'Kapasitas energi memadai untuk hari kerja normal.' : 'Cadangan terbatas, hindari kelelahan berlebih.')}`;
    }

    const rValEl = document.getElementById("simProjectedReadiness");
    if (rValEl) rValEl.textContent = projectedReadiness;
    const rBarEl = document.getElementById("simReadinessProgressBar");
    if (rBarEl) rBarEl.style.width = `${projectedReadiness}%`;
    const rDescEl = document.getElementById("simReadinessDescription");
    if (rDescEl) {
        rDescEl.textContent = projectedReadiness >= 80 
            ? 'Kesiapan sistem saraf dan kardiovaskular sangat optimal untuk menyerap beban latihan baru.' 
            : (projectedReadiness >= 65 ? 'Tingkat pemulihan memadai untuk sesi aerobik adaptif dan rutinitas aktif.' : 'Sistem saraf parasimpatis membutuhkan pemulihan tambahan; prioritaskan istirahat.');
    }

    const verdictEl = document.getElementById("simCoachingVerdict");
    if (verdictEl) {
        const tone = getScoreTone(projectedReadiness);
        let badgeClass = "badge-good";
        let verdictText = "Moderat: Batasi ke Jalan Santai / Mobility";

        if (tone.zone === "pine") {
            badgeClass = projectedReadiness >= 85 ? "badge-optimal" : "badge-good";
            verdictText = projectedReadiness >= 85
                ? "Optimal: Siap Latihan Intensif & Long Run"
                : "Optimal: Rekomendasi Lari Aerobik Zona 2";
        } else if (tone.zone === "ochre") {
            badgeClass = "badge-moderate";
            verdictText = "Moderat: Batasi ke Jalan Santai / Mobility";
        } else {
            badgeClass = "badge-critical";
            verdictText = "Rendah: Istirahat Penuh & Prioritas Tidur";
        }

        verdictEl.className = `sim-verdict-badge ${badgeClass} ${tone.cssClass}`;
        verdictEl.innerHTML = `<span class="verdict-dot"></span><span class="verdict-text">${verdictText}</span>`;
    }
}

function formatRaceTime(sec) {
    if (!sec || isNaN(sec) || sec <= 0) return "00:00";
    const totalSec = Math.round(sec);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) {
        return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatPacePerKm(paceSec) {
    if (!paceSec || isNaN(paceSec) || paceSec <= 0) return "--:-- /km";
    const m = Math.floor(paceSec / 60);
    const s = Math.round(paceSec % 60);
    return `${m}:${s.toString().padStart(2, '0')} /km`;
}

function setupRacePaceCalculator() {
    const pills = document.querySelectorAll("#raceDistancePills .dist-pill");
    const slider = document.getElementById("racePaceSlider");

    pills.forEach(pill => {
        pill.addEventListener("click", () => {
            pills.forEach(p => p.classList.remove("active"));
            pill.classList.add("active");
            userCustomizedRacePace = false;
            syncRacePaceCalculatorToPill(pill);
        });
    });

    if (slider) {
        slider.addEventListener("input", (e) => {
            userCustomizedRacePace = true;
            const paceSec = parseInt(e.target.value, 10);
            recalculateRacePace(activeRaceDistance, paceSec);
        });
    }

    setupRacePredictionCrossLinks();
    initRacePaceCalculator();
}

function syncRacePaceCalculatorToPill(pill) {
    const slider = document.getElementById("racePaceSlider");
    const dist = pill ? (parseFloat(pill.dataset && pill.dataset.distance) || 5.0) : 5.0;
    activeRaceDistance = dist;
    const predKey = (pill && pill.dataset && pill.dataset.predKey) ? pill.dataset.predKey : "predicted_time_5k_sec";

    let predSec = 0;
    if (dashboardData && dashboardData.performance_metrics && predKey && dashboardData.performance_metrics[predKey]) {
        predSec = Number(dashboardData.performance_metrics[predKey]);
    } else {
        const defaults = {
            predicted_time_5k_sec: 1671,
            predicted_time_10k_sec: 3623,
            predicted_time_half_marathon_sec: 8291,
            predicted_time_marathon_sec: 18686
        };
        predSec = defaults[predKey] || 1671;
    }

    const targetPace = Math.round(predSec / activeRaceDistance);
    if (slider) {
        slider.value = targetPace;
    }

    const noticeEl = document.getElementById("garminPredictionNotice");
    if (noticeEl) {
        noticeEl.textContent = `Prediksi Garmin: ${formatPacePerKm(targetPace)}`;
    }

    const subEl = document.getElementById("calcFinishSub");
    if (subEl) {
        subEl.textContent = `Prediksi Resmi: ${formatRaceTime(predSec)}`;
    }

    recalculateRacePace(activeRaceDistance, targetPace);
}

function setupRacePredictionCrossLinks() {
    const raceCards = document.querySelectorAll("#tab-performance .race-card");
    if (!raceCards || raceCards.length === 0) return;

    const pillIdsByIndex = ["pill5K", "pill10K", "pillHM", "pillM"];
    const pillIdsByDist = {
        "5K": "pill5K",
        "10K": "pill10K",
        "21.1K": "pillHM",
        "42.2K": "pillM"
    };

    raceCards.forEach((card, idx) => {
        if (card._raceCrossLinkBound) return;
        card._raceCrossLinkBound = true;

        const distTextEl = typeof card.querySelector === "function" ? card.querySelector(".race-distance") : null;
        const distKey = distTextEl && distTextEl.textContent ? distTextEl.textContent.trim() : "";
        const targetPillId = pillIdsByDist[distKey] || pillIdsByIndex[idx];
        if (!targetPillId) return;

        if (card.classList) card.classList.add("is-clickable");
        card.setAttribute("role", "button");
        card.setAttribute("tabindex", "0");
        card.setAttribute("data-race-pill", targetPillId);

        if (typeof card.querySelector === "function" && !card.querySelector(".race-action-hint") && typeof document.createElement === "function") {
            const hint = document.createElement("span");
            hint.className = "race-action-hint";
            hint.innerHTML = `<span>Simulasi Pace</span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;
            card.appendChild(hint);
        }

        const activateCard = () => {
            const pill = document.getElementById(targetPillId);
            if (pill && typeof pill.click === "function") {
                pill.click();
            }
            const calcSec = document.getElementById("racePaceCalculatorSection");
            if (calcSec && typeof calcSec.scrollIntoView === "function") {
                calcSec.scrollIntoView({ behavior: "smooth", block: "start" });
            }
        };

        card.addEventListener("click", activateCard);
        card.addEventListener("keydown", (e) => {
            if (e && (e.key === "Enter" || e.key === " ")) {
                if (typeof e.preventDefault === "function") e.preventDefault();
                activateCard();
            }
        });
    });
}

function initRacePaceCalculator() {
    const activePill = document.querySelector("#raceDistancePills .dist-pill.active");
    const slider = document.getElementById("racePaceSlider");
    if (!slider) return;

    if (!userCustomizedRacePace) {
        syncRacePaceCalculatorToPill(activePill);
        return;
    }

    const dist = activePill ? (parseFloat(activePill.dataset.distance) || 5.0) : 5.0;
    activeRaceDistance = dist;
    const paceSec = parseInt(slider.value, 10) || 334;
    recalculateRacePace(dist, paceSec);
}

function recalculateRacePace(distKm, paceSec) {
    const finishTimeSec = Math.round(distKm * paceSec);
    const finishEl = document.getElementById("calcFinishTime");
    if (finishEl) finishEl.textContent = formatRaceTime(finishTimeSec);

    const paceEl = document.getElementById("calcPacePerKm");
    if (paceEl) paceEl.textContent = formatPacePerKm(paceSec);

    let hrZoneText = "Zona 4 • Threshold / Ambang Laktat";
    if (paceSec < 300) {
        hrZoneText = "Zona 5 • Anaerobik Maksimal (> 168 BPM)";
    } else if (paceSec < 345) {
        hrZoneText = "Zona 4 • Threshold / Ambang Laktat (152–167 BPM)";
    } else if (paceSec < 405) {
        hrZoneText = "Zona 3 • Aerobik Sedang / Tempo (136–151 BPM)";
    } else if (paceSec < 510) {
        hrZoneText = "Zona 2 • Aerobik Ringan / Fat Burn (115–135 BPM)";
    } else {
        hrZoneText = "Zona 1 • Pemulihan Aktif (< 115 BPM)";
    }

    const hrZoneEl = document.getElementById("calcHRZone");
    if (hrZoneEl) hrZoneEl.textContent = hrZoneText;

    const tableBody = document.getElementById("raceSplitsBody");
    if (!tableBody) return;

    const standardCheckpoints = [
        { name: "1K", d: 1.0 },
        { name: "5K", d: 5.0 },
        { name: "10K", d: 10.0 },
        { name: "Half (21.1K)", d: 21.0975 }
    ];

    let validCheckpoints = standardCheckpoints.filter(c => c.d < distKm - 0.05);

    let prevD = 0;
    let rowsHtml = "";

    validCheckpoints.forEach(cp => {
        const segDist = cp.d - prevD;
        const segSec = Math.round(segDist * paceSec);
        const cumSec = Math.round(cp.d * paceSec);
        prevD = cp.d;

        rowsHtml += `
        <tr>
            <td><strong>${cp.name}</strong></td>
            <td>${cp.d.toFixed(2)} km</td>
            <td>${formatRaceTime(segSec)}</td>
            <td><strong>${formatRaceTime(cumSec)}</strong></td>
        </tr>
        `;
    });

    const finalSegDist = distKm - prevD;
    const finalSegSec = Math.round(finalSegDist * paceSec);
    const finishLabel = distKm >= 20 ? `${distKm.toFixed(1)}K` : `${distKm.toFixed(0)}K`;

    rowsHtml += `
    <tr class="finish-split-row">
        <td><strong>Finish (${finishLabel})</strong></td>
        <td>${distKm.toFixed(2)} km</td>
        <td>${formatRaceTime(finalSegSec)}</td>
        <td><strong>${formatRaceTime(finishTimeSec)}</strong></td>
    </tr>
    `;

    tableBody.innerHTML = rowsHtml;
}

// =============================================================================
// M2: WARM SANDSTONE & ALPINE PINE TELEMETRY INTERACTIVE VISUALIZATIONS & CONTROLS
// =============================================================================

function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function parseLocalDateYMD(dateStr) {
    if (!dateStr || typeof dateStr !== "string") return null;
    const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
}

function formatLocalDateYMD(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function formatSleepHM(sec) {
    if (sec === null || sec === undefined || isNaN(Number(sec)) || Number(sec) <= 0) return "--";
    const totalMin = Math.round(Number(sec) / 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h > 0) return `${h}j ${m}m`;
    return `${m}m`;
}

// -----------------------------------------------------------------------------
// 1. 14-Day KPI Micro-Sparklines & 7-Day Trend Badges
// -----------------------------------------------------------------------------

function renderKPISparklines(history) {
    const safeHistory = Array.isArray(history) ? history : [];
    const last14Days = [...safeHistory].slice(0, 14).reverse(); // oldest to newest
    const pal = getThemePalette();

    const configs = [
        {
            key: "steps",
            svgId: "kpiSparkSteps",
            deltaId: "kpiDeltaSteps",
            color: pal.pine,
            higherIsBetter: true,
            mode: "pct",
            unit: "",
            extract: (d) => d && d.total_steps !== null && d.total_steps !== undefined && !isNaN(Number(d.total_steps)) ? Number(d.total_steps) : null
        },
        {
            key: "bb",
            svgId: "kpiSparkBB",
            deltaId: "kpiDeltaBB",
            color: pal.terracotta,
            higherIsBetter: true,
            mode: "diff",
            unit: " vs 7 hari lalu",
            extract: (d) => {
                if (!d) return null;
                const raw = d.body_battery_max !== null && d.body_battery_max !== undefined ? d.body_battery_max : d.body_battery_latest;
                return raw !== null && raw !== undefined && !isNaN(Number(raw)) ? Number(raw) : null;
            }
        },
        {
            key: "sleep",
            svgId: "kpiSparkSleep",
            deltaId: "kpiDeltaSleep",
            color: pal.fjord,
            higherIsBetter: true,
            mode: "diff",
            unit: " vs 7 hari lalu",
            extract: (d) => d && d.sleep_score !== null && d.sleep_score !== undefined && !isNaN(Number(d.sleep_score)) ? Number(d.sleep_score) : null
        },
        {
            key: "rhr",
            svgId: "kpiSparkRHR",
            deltaId: "kpiDeltaRHR",
            color: pal.oxblood,
            higherIsBetter: false,
            mode: "diff",
            unit: " bpm",
            extract: (d) => d && d.resting_hr !== null && d.resting_hr !== undefined && !isNaN(Number(d.resting_hr)) ? Number(d.resting_hr) : null
        }
    ];

    configs.forEach(cfg => renderSingleSparkline(cfg, last14Days));
}

function renderSingleSparkline(cfg, last14Days) {
    const svgEl = document.getElementById(cfg.svgId);
    const deltaEl = document.getElementById(cfg.deltaId);

    const validVals = [];
    last14Days.forEach(d => {
        const val = cfg.extract(d);
        if (val !== null && isFinite(val)) {
            validVals.push(val);
        }
    });

    if (svgEl) {
        const w = 120;
        const h = 28;
        const padX = 4;
        const padY = 4;
        const innerW = w - padX * 2;
        const innerH = h - padY * 2;

        if (validVals.length < 2) {
            svgEl.innerHTML = `<line x1="${padX}" y1="${h / 2}" x2="${w - padX}" y2="${h / 2}" stroke="${cfg.color}" stroke-opacity="0.35" stroke-width="1.5" stroke-dasharray="3 3" />`;
        } else {
            const minVal = Math.min(...validVals);
            const maxVal = Math.max(...validVals);
            const range = maxVal - minVal;

            const coords = validVals.map((v, idx) => {
                const x = padX + (idx / (validVals.length - 1)) * innerW;
                const y = range === 0
                    ? h / 2
                    : padY + innerH - ((v - minVal) / range) * innerH;
                return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
            });

            const linePoints = coords.map(c => `${c.x},${c.y}`).join(" ");
            const first = coords[0];
            const last = coords[coords.length - 1];
            const areaPoints = `${first.x},${h} ${linePoints} ${last.x},${h}`;
            const gradId = `sparkGrad_${cfg.key}`;

            svgEl.innerHTML = `
                <defs>
                    <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="${cfg.color}" stop-opacity="0.32" />
                        <stop offset="100%" stop-color="${cfg.color}" stop-opacity="0.02" />
                    </linearGradient>
                </defs>
                <polygon points="${areaPoints}" fill="url(#${gradId})" />
                <polyline points="${linePoints}" fill="none" stroke="${cfg.color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                <circle cx="${last.x}" cy="${last.y}" r="2.6" fill="${cfg.color}" />
            `;
        }
    }

    if (deltaEl) {
        if (deltaEl.classList) {
            deltaEl.classList.remove("delta-up", "delta-down");
        }
        const recent7 = validVals.slice(-7);
        const prior7 = validVals.slice(0, Math.max(0, validVals.length - 7));

        if (recent7.length === 0 || prior7.length === 0) {
            deltaEl.textContent = "--";
            return;
        }

        const avgRecent = recent7.reduce((s, v) => s + v, 0) / recent7.length;
        const avgPrior = prior7.reduce((s, v) => s + v, 0) / prior7.length;

        if (cfg.mode === "pct") {
            if (avgPrior <= 0) {
                deltaEl.textContent = "--";
                return;
            }
            const pct = Math.round(((avgRecent - avgPrior) / avgPrior) * 100);
            deltaEl.textContent = `${pct >= 0 ? "+" : ""}${pct}% dibanding rata-rata 7 hari`;
            if (deltaEl.classList) {
                deltaEl.classList.add(pct >= 0 ? "delta-up" : "delta-down");
            }
        } else {
            const diff = Math.round(avgRecent - avgPrior);
            deltaEl.textContent = `${diff > 0 ? "+" : ""}${diff}${cfg.unit}`;
            const isPositiveOutcome = cfg.higherIsBetter ? diff >= 0 : diff <= 0;
            if (deltaEl.classList) {
                deltaEl.classList.add(isPositiveOutcome ? "delta-up" : "delta-down");
            }
        }
    }
}

// -----------------------------------------------------------------------------
// 2. Body Battery Energy Balance Toggle
// -----------------------------------------------------------------------------

function setupBodyBatteryModeToggle() {
    const toggle = document.getElementById("bbModeToggle");
    if (!toggle || typeof toggle.querySelectorAll !== "function") return;
    const pills = toggle.querySelectorAll(".toggle-pill");
    if (!pills || pills.length === 0) return;

    pills.forEach(pill => {
        pill.addEventListener("click", () => {
            pills.forEach(p => p.classList && p.classList.remove("active"));
            if (pill.classList) pill.classList.add("active");
            bodyBatteryMode = (pill.dataset && pill.dataset.bbMode) || "peak";
            if (dashboardData && dashboardData.daily_history) {
                renderBodyBatteryChart(getWindowSliceEndingAt(dashboardData.daily_history, currentRange, getActiveCycleDate()));
            }
        });
    });
}

// -----------------------------------------------------------------------------
// 3. Interactive Sleep Architecture & Night Inspector
// -----------------------------------------------------------------------------

function isValidSleepNight(d) {
    if (!d) return false;
    if (typeof GarminAnalyticsEngine !== "undefined" && typeof GarminAnalyticsEngine.getActualSleepSec === "function") {
        const sec = GarminAnalyticsEngine.getActualSleepSec(d);
        return sec !== null && sec > 0;
    }
    const deep = Number(d.deep_sleep_sec) || 0;
    const rem = Number(d.rem_sleep_sec) || 0;
    const light = Number(d.light_sleep_sec) || 0;
    const total = Number(d.total_sleep_sec) || 0;
    return total > 0 || (deep + rem + light) > 0;
}

function setupSleepArchitectureControls() {
    const select = document.getElementById("sleepNightSelect");
    if (!select) return;
    select.addEventListener("change", (e) => {
        const chosenDate = e && e.target ? e.target.value : "";
        if (!chosenDate) return;
        selectedSleepDate = chosenDate;
        const match = sleepArchHistoryCache.find(d => d.calendar_date === chosenDate);
        if (match) {
            updateSleepInspector(match);
        }
    });
}

function renderSleepArchitectureChart(history) {
    sleepArchHistoryCache = Array.isArray(history) ? history : [];
    const canvas = document.getElementById("sleepArchitectureChart");
    const select = document.getElementById("sleepNightSelect");

    const validNights = sleepArchHistoryCache.filter(isValidSleepNight);
    if (select) {
        if (validNights.length === 0) {
            select.innerHTML = `<option value="">-- Tidak ada data --</option>`;
        } else {
            const newestFirst = [...validNights].reverse();
            select.innerHTML = newestFirst.map(d =>
                `<option value="${escapeHtml(d.calendar_date)}">${escapeHtml(formatDateIndo(d.calendar_date))}</option>`
            ).join("");

            const hasSelected = selectedSleepDate && validNights.some(d => d.calendar_date === selectedSleepDate);
            const activeNight = hasSelected
                ? validNights.find(d => d.calendar_date === selectedSleepDate)
                : newestFirst[0];

            if (activeNight) {
                selectedSleepDate = activeNight.calendar_date;
                select.value = activeNight.calendar_date;
                updateSleepInspector(activeNight);
            }
        }
    } else if (validNights.length > 0) {
        updateSleepInspector(validNights[validNights.length - 1]);
    } else {
        updateSleepInspector(null);
    }

    if (validNights.length === 0) {
        updateSleepInspector(null);
    }

    if (!canvas) return;
    if (typeof Chart === 'undefined') {
        if (sleepArchitectureChart) { sleepArchitectureChart.destroy(); sleepArchitectureChart = null; }
        showChartOfflineFallback(canvas, buildSleepArchOfflineSvg(sleepArchHistoryCache));
        return;
    }
    hideChartOfflineFallback(canvas);

    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext("2d") : canvas;
    const labels = sleepArchHistoryCache.map(d => formatDateLabel(d.calendar_date));
    const toHours = (val) => (val !== null && val !== undefined && !isNaN(Number(val)) && Number(val) > 0)
        ? Number((Number(val) / 3600).toFixed(2))
        : 0;

    const deepData = sleepArchHistoryCache.map(d => toHours(d.deep_sleep_sec));
    const remData = sleepArchHistoryCache.map(d => toHours(d.rem_sleep_sec));
    const lightData = sleepArchHistoryCache.map(d => toHours(d.light_sleep_sec));
    const awakeData = sleepArchHistoryCache.map(d => toHours(d.awake_sec));

    const pal = getThemePalette();
    const compact = isCompactViewport();
    const veryNarrow = isVeryNarrowViewport();
    if (sleepArchitectureChart) sleepArchitectureChart.destroy();

    sleepArchitectureChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Deep (Jam)',
                    data: deepData,
                    backgroundColor: pal.sleepDeep,
                    borderRadius: 3
                },
                {
                    label: 'REM (Jam)',
                    data: remData,
                    backgroundColor: pal.sleepRem,
                    borderRadius: 3
                },
                {
                    label: 'Light (Jam)',
                    data: lightData,
                    backgroundColor: pal.lightSleep,
                    borderRadius: 3
                },
                {
                    label: 'Awake (Jam)',
                    data: awakeData,
                    backgroundColor: pal.sleepAwake,
                    borderRadius: 3
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            onClick: (evt, elements) => {
                if (elements && elements.length > 0) {
                    const idx = elements[0].index;
                    const clickedDay = sleepArchHistoryCache[idx];
                    if (clickedDay && isValidSleepNight(clickedDay)) {
                        selectedSleepDate = clickedDay.calendar_date;
                        const selEl = document.getElementById("sleepNightSelect");
                        if (selEl) selEl.value = clickedDay.calendar_date;
                        updateSleepInspector(clickedDay);
                    }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    ...pal.tooltip,
                    callbacks: {
                        label: (context) => {
                            const hrs = Number(context.raw) || 0;
                            return `${context.dataset.label}: ${hrs.toFixed(2)} jam`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    stacked: true,
                    grid: { display: false },
                    ticks: compact
                        ? { maxTicksLimit: 6, maxRotation: 0, autoSkip: true, font: { size: 10 }, color: pal.textSecondary }
                        : { color: pal.textSecondary }
                },
                y: {
                    stacked: true,
                    min: 0,
                    title: { display: !veryNarrow, text: 'Jam', color: pal.textSecondary },
                    ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
                    grid: { color: pal.gridColor }
                }
            }
        }
    });
}

function updateSleepInspector(day) {
    const scoreEl = document.getElementById("sleepInspScore");
    const totalEl = document.getElementById("sleepInspTotal");
    const stressEl = document.getElementById("sleepInspStress");

    const phaseEls = [
        { val: "sleepPhaseDeep", fill: "sleepPhaseDeepFill" },
        { val: "sleepPhaseRem", fill: "sleepPhaseRemFill" },
        { val: "sleepPhaseLight", fill: "sleepPhaseLightFill" },
        { val: "sleepPhaseAwake", fill: "sleepPhaseAwakeFill" }
    ];

    if (!day) {
        if (scoreEl) scoreEl.textContent = "--";
        if (totalEl) totalEl.textContent = "--";
        if (stressEl) stressEl.textContent = "--";
        phaseEls.forEach(p => {
            const vEl = document.getElementById(p.val);
            const fEl = document.getElementById(p.fill);
            if (vEl) vEl.textContent = "--";
            if (fEl && fEl.style) fEl.style.width = "0%";
        });
        return;
    }

    const deep = Math.max(0, Number(day.deep_sleep_sec) || 0);
    const rem = Math.max(0, Number(day.rem_sleep_sec) || 0);
    const light = Math.max(0, Number(day.light_sleep_sec) || 0);
    const awake = Math.max(0, Number(day.awake_sec) || 0);

    const sleepPhaseSum = deep + rem + light;
    const inBedTotal = deep + rem + light + awake;
    const denom = inBedTotal > 0 ? inBedTotal : (Number(day.sleeping_seconds) || 1);

    const hasEngine = typeof GarminAnalyticsEngine !== "undefined";
    const actualSleepSec = (hasEngine && GarminAnalyticsEngine.getActualSleepSec)
        ? GarminAnalyticsEngine.getActualSleepSec(day)
        : (sleepPhaseSum > 0 ? sleepPhaseSum : (Number(day.total_sleep_sec) || null));
    const sessionSleepSec = (hasEngine && GarminAnalyticsEngine.getSessionSleepSec)
        ? GarminAnalyticsEngine.getSessionSleepSec(day)
        : (inBedTotal > 0 ? inBedTotal : (Number(day.sleeping_seconds) || null));
    const eff = (hasEngine && GarminAnalyticsEngine.computeSleepEfficiency)
        ? GarminAnalyticsEngine.computeSleepEfficiency(day)
        : { pct: null, status: "unavailable", label: "Efisiensi Tidak Tersedia" };

    if (scoreEl) {
        if (day.sleep_score !== null && day.sleep_score !== undefined) {
            const qual = day.sleep_quality_qualifier ? ` (${day.sleep_quality_qualifier})` : "";
            scoreEl.textContent = `${day.sleep_score}${qual}`;
        } else {
            scoreEl.textContent = "--";
        }
    }

    if (totalEl) {
        if (eff.status === "inconsistent") {
            totalEl.textContent = `${actualSleepSec ? formatSleepHM(actualSleepSec) : "-"} (${eff.label})`;
        } else if (actualSleepSec && sessionSleepSec && sessionSleepSec !== actualSleepSec) {
            const effSuffix = eff.pct !== null ? ` · ${eff.pct}%` : "";
            totalEl.textContent = `${formatSleepHM(actualSleepSec)} (${formatSleepHM(sessionSleepSec)}${effSuffix})`;
        } else {
            totalEl.textContent = formatSleepHM(actualSleepSec || sessionSleepSec);
        }
    }

    if (stressEl) {
        stressEl.textContent = (day.avg_sleep_stress !== null && day.avg_sleep_stress !== undefined && !isNaN(Number(day.avg_sleep_stress)))
            ? String(Math.round(Number(day.avg_sleep_stress)))
            : "--";
    }

    let pDeep = 0, pRem = 0, pLight = 0, pAwake = 0;
    if (inBedTotal > 0) {
        pDeep = Math.round((deep / denom) * 100);
        pRem = Math.round((rem / denom) * 100);
        pLight = Math.round((light / denom) * 100);
        pAwake = Math.max(0, 100 - pDeep - pRem - pLight);
    }

    const phases = [
        { valId: "sleepPhaseDeep", fillId: "sleepPhaseDeepFill", sec: deep, pct: pDeep },
        { valId: "sleepPhaseRem", fillId: "sleepPhaseRemFill", sec: rem, pct: pRem },
        { valId: "sleepPhaseLight", fillId: "sleepPhaseLightFill", sec: light, pct: pLight },
        { valId: "sleepPhaseAwake", fillId: "sleepPhaseAwakeFill", sec: awake, pct: pAwake }
    ];

    phases.forEach(p => {
        const vEl = document.getElementById(p.valId);
        const fEl = document.getElementById(p.fillId);
        if (vEl) {
            vEl.textContent = inBedTotal > 0 ? `${formatSleepHM(p.sec)} (${p.pct}%)` : "--";
        }
        if (fEl && fEl.style) {
            fEl.style.width = `${inBedTotal > 0 ? p.pct : 0}%`;
        }
    });
}

// -----------------------------------------------------------------------------
// 4. Interactive 90-Day Training Consistency & Telemetry Heatmap
// -----------------------------------------------------------------------------

function setupTelemetryHeatmapControls() {
    const modeToggle = document.getElementById("heatmapModeToggle");
    if (modeToggle && typeof modeToggle.querySelectorAll === "function") {
        const pills = modeToggle.querySelectorAll(".toggle-pill");
        pills.forEach(pill => {
            pill.addEventListener("click", () => {
                pills.forEach(p => p.classList && p.classList.remove("active"));
                if (pill.classList) pill.classList.add("active");
                heatmapMode = (pill.dataset && pill.dataset.heatmapMode) || "steps";
                renderTelemetryHeatmap();
            });
        });
    }

    const grid = document.getElementById("heatmapGrid");
    if (grid) {
        grid.addEventListener("click", (e) => {
            const cell = e && e.target && typeof e.target.closest === "function"
                ? e.target.closest(".heatmap-cell[data-date]")
                : null;
            if (cell && cell.dataset && cell.dataset.date) {
                selectHeatmapDate(cell.dataset.date);
            }
        });
        grid.addEventListener("keydown", (e) => {
            if (!e || (e.key !== "Enter" && e.key !== " ")) return;
            const cell = e.target && typeof e.target.closest === "function"
                ? e.target.closest(".heatmap-cell[data-date]")
                : null;
            if (cell && cell.dataset && cell.dataset.date) {
                if (typeof e.preventDefault === "function") e.preventDefault();
                selectHeatmapDate(cell.dataset.date);
            }
        });
    }

    const inspector = document.getElementById("heatmapDayInspector");
    if (inspector) {
        inspector.addEventListener("click", (e) => {
            const pill = e && e.target && typeof e.target.closest === "function"
                ? e.target.closest(".heatmap-workout-pill[data-activity-id]")
                : null;
            if (pill && pill.dataset && pill.dataset.activityId) {
                openActivityModal(pill.dataset.activityId);
            }
        });
    }
}

function computeHeatmapLevel(mode, day, dayActs) {
    if (mode === "workouts") {
        if (!dayActs || dayActs.length === 0) return { level: 0, isEmpty: true };
        const totalCal = dayActs.reduce((s, a) => s + (Number(a.calories) || 0), 0);
        const totalMin = dayActs.reduce((s, a) => s + ((Number(a.duration_sec) || 0) / 60), 0);
        if (totalCal >= 700 || totalMin >= 75 || dayActs.length >= 3) return { level: 4, isEmpty: false };
        if (totalCal >= 400 || totalMin >= 45 || dayActs.length >= 2) return { level: 3, isEmpty: false };
        if (totalCal >= 200 || totalMin >= 25) return { level: 2, isEmpty: false };
        return { level: 1, isEmpty: false };
    }

    if (mode === "recovery") {
        if (!day) return { level: 0, isEmpty: true };
        const score = day.sleep_score !== null && day.sleep_score !== undefined ? Number(day.sleep_score) : null;
        const bb = day.body_battery_max !== null && day.body_battery_max !== undefined ? Number(day.body_battery_max) : null;
        if (score === null && bb === null) return { level: 0, isEmpty: true };
        const composite = (score !== null && bb !== null) ? (score * 0.6 + bb * 0.4) : (score !== null ? score : bb);
        if (composite >= 80) return { level: 4, isEmpty: false };
        if (composite >= 65) return { level: 3, isEmpty: false };
        if (composite >= 45) return { level: 2, isEmpty: false };
        return { level: 1, isEmpty: false };
    }

    // Default: 'steps'
    if (!day || day.total_steps === null || day.total_steps === undefined) return { level: 0, isEmpty: true };
    const steps = Number(day.total_steps) || 0;
    const goal = Number(day.step_goal) || 5000;
    if (steps <= 0) return { level: 0, isEmpty: true };
    const ratio = steps / goal;
    if (ratio >= 1.0) return { level: 4, isEmpty: false };
    if (ratio >= 0.85) return { level: 3, isEmpty: false };
    if (ratio >= 0.50) return { level: 2, isEmpty: false };
    return { level: 1, isEmpty: false };
}

function getHeatmapMaps() {
    const dayMap = new Map();
    const actMap = new Map();
    const days = (dashboardData && Array.isArray(dashboardData.daily_history)) ? dashboardData.daily_history : [];
    const acts = (dashboardData && Array.isArray(dashboardData.activities)) ? dashboardData.activities : [];

    days.forEach(d => {
        if (d && d.calendar_date) {
            dayMap.set(d.calendar_date, d);
        }
    });

    acts.forEach(a => {
        const dt = a.calendar_date || (a.start_time_local ? String(a.start_time_local).slice(0, 10) : null);
        if (dt) {
            if (!actMap.has(dt)) actMap.set(dt, []);
            actMap.get(dt).push(a);
        }
    });

    return { dayMap, actMap, days };
}

function renderTelemetryHeatmap() {
    const grid = document.getElementById("heatmapGrid");
    if (!grid || !dashboardData) return;

    const { dayMap, actMap, days } = getHeatmapMaps();
    const activeCycle = getActiveCycleDate();
    const latestValid = (activeCycle && dayMap.get(activeCycle)) || days.find(d => d && d.calendar_date) || null;
    const endDate = latestValid ? (parseLocalDateYMD(latestValid.calendar_date) || new Date()) : new Date();
    const spanDays = 90;
    const startDate = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() - (spanDays - 1));

    const startMonIdx = (startDate.getDay() + 6) % 7; // Mon=0 .. Sun=6
    let html = "";
    for (let s = 0; s < startMonIdx; s++) {
        html += `<button type="button" class="heatmap-cell level-0 heatmap-spacer" disabled aria-hidden="true" tabindex="-1"></button>`;
    }

    const monthsShort = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const monthStarts = [];
    let lastMonthKey = "";

    const datesInSpan = [];
    let activeDays = 0;
    let goalHits = 0;
    let workoutDays = 0;
    let totalWorkouts = 0;

    for (let i = 0; i < spanDays; i++) {
        const cur = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
        const dateStr = formatLocalDateYMD(cur);
        datesInSpan.push(dateStr);

        const colIdx = Math.floor((startMonIdx + i) / 7);
        const monthKey = `${cur.getFullYear()}-${cur.getMonth()}`;
        if (monthKey !== lastMonthKey) {
            monthStarts.push({ col: colIdx, label: monthsShort[cur.getMonth()] || "" });
            lastMonthKey = monthKey;
        }

        const day = dayMap.get(dateStr) || null;
        const dayActs = actMap.get(dateStr) || [];
        if (day && day.total_steps != null && Number(day.total_steps) > 0) {
            activeDays++;
            const goal = Number(day.step_goal) || 5000;
            if (Number(day.total_steps) >= goal) goalHits++;
        }
        if (dayActs.length > 0) {
            workoutDays++;
            totalWorkouts += dayActs.length;
        }

        const { level, isEmpty } = computeHeatmapLevel(heatmapMode, day, dayActs);

        const emptyAttr = isEmpty ? ' data-empty="true"' : "";
        const labelDate = formatDateIndo(dateStr);
        const stepsText = day && day.total_steps != null ? `${Number(day.total_steps).toLocaleString("id-ID")} langkah` : "Tidak ada data";
        const titleStr = `${labelDate} • ${stepsText}${dayActs.length > 0 ? ` • ${dayActs.length} latihan` : ""}`;

        html += `<button type="button" class="heatmap-cell level-${level}" data-date="${dateStr}"${emptyAttr} title="${escapeHtml(titleStr)}" aria-label="${escapeHtml(titleStr)}"></button>`;
    }

    grid.innerHTML = html;

    const monthsEl = document.getElementById("heatmapMonths");
    if (monthsEl) {
        const filteredMonths = monthStarts.filter((m, idx) => {
            if (idx === 0 && monthStarts.length > 1 && (monthStarts[1].col - m.col) < 2) {
                return false;
            }
            return true;
        });
        monthsEl.innerHTML = filteredMonths.map(m =>
            `<span class="heatmap-month-label" style="grid-column: ${m.col + 1}">${escapeHtml(m.label)}</span>`
        ).join("");
    }

    const summaryEl = document.getElementById("heatmapSummaryStats");
    if (summaryEl) {
        const hitRatePct = activeDays > 0 ? Math.round((goalHits / activeDays) * 100) : 0;
        summaryEl.innerHTML = `
            <span class="heatmap-summary-chip">Hari Aktif: <strong>${activeDays}/90</strong></span>
            <span class="heatmap-summary-chip">Target Langkah: <strong>${goalHits} (${hitRatePct}%)</strong></span>
            <span class="heatmap-summary-chip">Latihan: <strong>${totalWorkouts} sesi (${workoutDays} hari)</strong></span>
        `;
    }

    let defaultDate = selectedHeatmapDate && datesInSpan.includes(selectedHeatmapDate)
        ? selectedHeatmapDate
        : null;

    if (!defaultDate) {
        const reversedDates = [...datesInSpan].reverse();
        defaultDate = reversedDates.find(dt => dayMap.has(dt)) || datesInSpan[datesInSpan.length - 1];
    }

    if (defaultDate) {
        selectHeatmapDate(defaultDate);
    }
}

function selectHeatmapDate(dateStr) {
    selectedHeatmapDate = dateStr;
    const grid = document.getElementById("heatmapGrid");
    if (grid && typeof grid.querySelectorAll === "function") {
        const cells = grid.querySelectorAll(".heatmap-cell[data-date]");
        cells.forEach(c => {
            if (c.classList) {
                c.classList.toggle("is-selected", c.dataset && c.dataset.date === dateStr);
            }
        });
    }

    const { dayMap, actMap } = getHeatmapMaps();
    renderHeatmapDayInspector(dateStr, dayMap.get(dateStr) || null, actMap.get(dateStr) || []);
}

function renderHeatmapDayInspector(dateStr, day, dayActs) {
    const inspector = document.getElementById("heatmapDayInspector");
    if (!inspector) return;

    const formattedDate = formatDateIndo(dateStr) || dateStr;
    const stepsStr = day && day.total_steps != null
        ? `${Number(day.total_steps).toLocaleString("id-ID")} / ${(Number(day.step_goal) || 5000).toLocaleString("id-ID")}`
        : "--";
    const bbStr = day && (day.body_battery_max != null || day.body_battery_min != null)
        ? `${day.body_battery_max != null ? day.body_battery_max : "--"} / ${day.body_battery_min != null ? day.body_battery_min : "--"}`
        : "--";
    const sleepStr = day && day.sleep_score != null ? `${day.sleep_score}` : "--";
    const rhrStr = day && day.resting_hr != null ? `${day.resting_hr} bpm` : "--";
    const stressStr = day && day.avg_stress != null ? `${day.avg_stress}` : "--";

    const workoutsHtml = (dayActs && dayActs.length > 0)
        ? dayActs.map(a => {
            const label = ACTIVITY_TYPE_LABELS[a.activity_type] || a.activity_type || "Latihan";
            const name = a.activity_name || label;
            return `<button type="button" class="heatmap-workout-pill" data-activity-id="${escapeHtml(a.activity_id)}">${escapeHtml(name)} (${escapeHtml(label)})</button>`;
        }).join("")
        : `<span class="section-subtitle">Tidak ada sesi latihan tercatat pada tanggal ini</span>`;

    inspector.innerHTML = `
        <div class="heatmap-insp-header">
            <span class="heatmap-insp-date">${escapeHtml(formattedDate)}</span>
            <span class="section-subtitle">${day ? "Telemetri Harian Tersedia" : "Tidak ada sinkronisasi pada tanggal ini"}</span>
        </div>
        <div class="heatmap-insp-metrics">
            <div class="heatmap-insp-stat"><span>Langkah / Target</span><strong>${escapeHtml(stepsStr)}</strong></div>
            <div class="heatmap-insp-stat"><span>Body Battery (Max/Min)</span><strong>${escapeHtml(bbStr)}</strong></div>
            <div class="heatmap-insp-stat"><span>Skor Tidur</span><strong>${escapeHtml(sleepStr)}</strong></div>
            <div class="heatmap-insp-stat"><span>Resting HR</span><strong>${escapeHtml(rhrStr)}</strong></div>
            <div class="heatmap-insp-stat"><span>Stres Rata-rata</span><strong>${escapeHtml(stressStr)}</strong></div>
        </div>
        <div class="heatmap-workouts-row">
            ${workoutsHtml}
        </div>
    `;
}

// -----------------------------------------------------------------------------
// 5. Activity Modal 5-Zone HR Gauge Bar (Unified Thresholds)
// -----------------------------------------------------------------------------

function getUnifiedHRZoneNumber(hr) {
    if (!hr || isNaN(Number(hr)) || Number(hr) <= 0) return 0;
    const val = Number(hr);
    if (val < 115) return 1;
    if (val < 135) return 2;
    if (val < 152) return 3;
    if (val < 168) return 4;
    return 5;
}

function hrValueToBarPercent(hr) {
    if (!hr || isNaN(Number(hr)) || Number(hr) <= 0) return null;
    const val = Number(hr);
    let pct = 0;
    if (val < 115) {
        pct = Math.max(0, Math.min(1, (val - 80) / 35)) * 20;
    } else if (val < 135) {
        pct = 20 + ((val - 115) / 20) * 20;
    } else if (val < 152) {
        pct = 40 + ((val - 135) / 17) * 20;
    } else if (val < 168) {
        pct = 60 + ((val - 152) / 16) * 20;
    } else {
        pct = 80 + Math.max(0, Math.min(1, (val - 168) / 32)) * 20;
    }
    return Math.max(2, Math.min(98, Number(pct.toFixed(1))));
}

function renderModalHRZoneBar(activityOrAvgHr, maxHrOrZones) {
    const container = document.getElementById("modalHRZoneBar");
    if (!container) return;

    const isObj = activityOrAvgHr && typeof activityOrAvgHr === "object";
    const avgHr = isObj ? activityOrAvgHr.avg_hr : activityOrAvgHr;
    const maxHr = isObj ? activityOrAvgHr.max_hr : (typeof maxHrOrZones === "number" ? maxHrOrZones : null);
    const hrZones = isObj ? maxHrOrZones : null;

    if (isObj && typeof GarminAnalyticsEngine !== "undefined" && typeof GarminAnalyticsEngine.evaluateActivityAgainstGoal === "function") {
        const evalRes = GarminAnalyticsEngine.evaluateActivityAgainstGoal(activityOrAvgHr, null, hrZones);
        if (evalRes.hasZoneBreakdown) {
            const trackSegs = evalRes.zones
                .filter(z => z.pct > 0)
                .map(z => {
                    const durText = z.seconds ? DashboardFormatters.formatDuration(z.seconds, "compact") : "0m";
                    return `<div class="hr-zone-dist-seg z${z.zone}" style="width: ${z.pct}%;" title="Zona ${z.zone}: ${z.pct}% (${durText})"></div>`;
                })
                .join("");

            const legendItems = evalRes.zones
                .map(z => {
                    const durText = z.seconds ? DashboardFormatters.formatDuration(z.seconds, "compact") : "0m";
                    return `<span class="hr-zone-dist-chip"><i class="hr-z-dot z${z.zone}"></i>Z${z.zone} ${z.pct}% (${durText})</span>`;
                })
                .join("");

            container.innerHTML = `
                <div class="hr-zone-dist-track" role="img" aria-label="Distribusi waktu 5 zona detak jantung">${trackSegs}</div>
                <div class="hr-zone-dist-legend">${legendItems}</div>
            `;
            return;
        }
    }

    const activeZone = getUnifiedHRZoneNumber(avgHr);
    const avgPct = hrValueToBarPercent(avgHr);
    const maxPct = hrValueToBarPercent(maxHr);

    const segsHtml = [1, 2, 3, 4, 5].map(z =>
        `<div class="hr-zone-seg z${z}${activeZone === z ? " is-active" : ""}"></div>`
    ).join("");

    const avgMarkerHtml = avgPct !== null
        ? `<div class="hr-zone-marker" style="left: ${avgPct}%;" title="Avg HR: ${Math.round(avgHr)} bpm"></div>`
        : "";
    const maxMarkerHtml = maxPct !== null
        ? `<div class="hr-zone-marker marker-max" style="left: ${maxPct}%;" title="Max HR: ${Math.round(maxHr)} bpm"></div>`
        : "";

    const estNote = (avgPct !== null)
        ? `<div class="hr-zone-est-note">Estimasi dari Avg HR (${Math.round(avgHr)} bpm &rarr; Zona ${activeZone}); rincian waktu per zona tidak tersedia.</div>`
        : `<div class="hr-zone-est-note">Data detak jantung tidak tersedia untuk sesi ini.</div>`;

    container.innerHTML = `
        <div class="hr-zone-track">
            ${segsHtml}
            ${avgMarkerHtml}
            ${maxMarkerHtml}
        </div>
        <div class="hr-zone-legend">
            <span>Z1 &lt;115</span>
            <span>Z2 115–134</span>
            <span>Z3 135–151</span>
            <span>Z4 152–167</span>
            <span>Z5 168+</span>
        </div>
        ${estNote}
    `;
}

// -----------------------------------------------------------------------------
// 6. Performance Tab: Training Load Scatter & Sport / HR Zone Distribution
// -----------------------------------------------------------------------------

const SPORT_COLOR_MAP = {
    running: "#135e42",
    cycling: "#9e3b18",
    strength_training: "#854b07",
    walking: "#1a5470",
    paddelball: "#256f91",
    tennis_v2: "#1f7a58",
    breathwork: "#574e42"
};

function renderTrainingAnalytics() {
    if (!dashboardData) return;
    const acts = Array.isArray(dashboardData.activities) ? dashboardData.activities : [];
    renderTrainingLoadScatterChart(acts);
    renderSportDistribution(acts);
}

function renderTrainingLoadScatterChart(activities) {
    const canvas = document.getElementById("trainingLoadScatterChart");
    if (!canvas) return;
    if (typeof Chart === 'undefined') {
        if (trainingLoadScatterChart) { trainingLoadScatterChart.destroy(); trainingLoadScatterChart = null; }
        showChartOfflineFallback(canvas, buildTrainingLoadScatterOfflineSvg(activities));
        return;
    }
    hideChartOfflineFallback(canvas);
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext("2d") : canvas;

    const pal = getThemePalette();
    const grouped = new Map();
    activities.forEach(a => {
        if (a.aerobic_training_effect == null && a.anaerobic_training_effect == null) return;
        const typeKey = a.activity_type || "other";
        if (!grouped.has(typeKey)) grouped.set(typeKey, []);
        grouped.get(typeKey).push({
            x: Number(a.aerobic_training_effect) || 0,
            y: Number(a.anaerobic_training_effect) || 0,
            activityId: a.activity_id,
            activityName: a.activity_name || (ACTIVITY_TYPE_LABELS[typeKey] || typeKey),
            dateStr: formatDateIndo(a.calendar_date || (a.start_time_local ? String(a.start_time_local).slice(0, 10) : ""))
        });
    });

    const datasets = Array.from(grouped.entries()).map(([typeKey, pts]) => {
        const color = pal.sportColors[typeKey] || pal.textMuted;
        return {
            label: ACTIVITY_TYPE_LABELS[typeKey] || typeKey,
            data: pts,
            backgroundColor: color,
            borderColor: pal.pointBorderColor,
            borderWidth: 1,
            pointRadius: 5.5,
            pointHoverRadius: 7.5
        };
    });

    const compact = isCompactViewport();
    const veryNarrow = isVeryNarrowViewport();
    if (trainingLoadScatterChart) trainingLoadScatterChart.destroy();

    trainingLoadScatterChart = new Chart(ctx, {
        type: 'scatter',
        data: { datasets: datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            onClick: (evt, elements, chart) => {
                if (!elements || elements.length === 0) return;
                const el = elements[0];
                const chartRef = chart || trainingLoadScatterChart;
                if (!chartRef || !chartRef.data || !chartRef.data.datasets) return;
                const ds = chartRef.data.datasets[el.datasetIndex];
                const pt = ds && ds.data ? ds.data[el.index] : null;
                if (pt && pt.activityId !== undefined && pt.activityId !== null) {
                    openActivityModal(pt.activityId);
                }
            },
            plugins: {
                legend: { position: 'top', labels: { boxWidth: 10, font: { size: compact ? 10 : 11 }, color: pal.textSecondary } },
                tooltip: {
                    ...pal.tooltip,
                    callbacks: {
                        label: (context) => {
                            const raw = context.raw || {};
                            const aero = Number(raw.x || 0).toFixed(1);
                            const anaero = Number(raw.y || 0).toFixed(1);
                            return `${raw.activityName || context.dataset.label} (${raw.dateStr || "--"}): Aero ${aero} / Anaero ${anaero}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    min: 0,
                    max: 5,
                    title: {
                        display: true,
                        text: veryNarrow ? 'Aerobic TE' : 'Aerobic Training Effect',
                        color: pal.textSecondary,
                        ...(compact ? { font: { size: 10 } } : {})
                    },
                    ticks: compact
                        ? { maxTicksLimit: 6, maxRotation: 0, font: { size: 10 }, color: pal.textSecondary }
                        : { color: pal.textSecondary },
                    grid: { color: pal.gridColor }
                },
                y: {
                    min: 0,
                    max: 5,
                    title: {
                        display: !veryNarrow,
                        text: 'Anaerobic Training Effect',
                        color: pal.textSecondary
                    },
                    ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
                    grid: { color: pal.gridColor }
                }
            }
        }
    });
}

function renderSportDistribution(activities) {
    const container = document.getElementById("sportDistributionList");
    if (!container) return;

    if (!activities || activities.length === 0) {
        container.innerHTML = `<div class="section-subtitle">Belum ada aktivitas tercatat.</div>`;
        return;
    }

    const pal = getThemePalette();
    const totalSessions = activities.length;
    const sportStats = new Map();
    const zoneCounts = [0, 0, 0, 0, 0];
    let totalHrSessions = 0;

    activities.forEach(a => {
        const key = a.activity_type || "other";
        if (!sportStats.has(key)) {
            sportStats.set(key, { key, count: 0, sec: 0, cal: 0 });
        }
        const entry = sportStats.get(key);
        entry.count += 1;
        entry.sec += Number(a.duration_sec) || 0;
        entry.cal += Number(a.calories) || 0;

        const z = getUnifiedHRZoneNumber(a.avg_hr);
        if (z >= 1 && z <= 5) {
            zoneCounts[z - 1] += 1;
            totalHrSessions += 1;
        }
    });

    const sortedSports = Array.from(sportStats.values()).sort((a, b) => b.count - a.count);
    const sportPcts = roundPercentagesLargestRemainder(sortedSports.map(s => s.count));
    const sportsHtml = sortedSports.map((s, idx) => {
        const label = ACTIVITY_TYPE_LABELS[s.key] || s.key;
        const color = pal.sportColors[s.key] || pal.textMuted;
        const pct = sportPcts[idx] || 0;
        const hrs = DashboardFormatters.formatNumber(s.sec / 3600, 1);
        const cal = DashboardFormatters.formatNumber(Math.round(s.cal), 0);
        return `
            <div class="sport-dist-item">
                <div class="sport-dist-row">
                    <span class="sport-dist-name">${escapeHtml(label)}</span>
                    <span class="sport-dist-meta">${s.count} sesi (${pct}%) • ${hrs} jam • ${cal} kcal</span>
                </div>
                <div class="sport-dist-track">
                    <div class="sport-dist-fill" style="width: ${pct}%; background: ${color};"></div>
                </div>
            </div>
        `;
    }).join("");

    const zoneDefs = [
        { label: "Z1 <115", color: "#7a7165" },
        { label: "Z2 115–134", color: "#1f7a58" },
        { label: "Z3 135–151", color: "#256f91" },
        { label: "Z4 152–167", color: "#b56b0d" },
        { label: "Z5 168+", color: "#c92a3e" }
    ];

    const zonePcts = roundPercentagesLargestRemainder(zoneCounts);
    const hrRowsHtml = zoneDefs.map((zd, idx) => {
        const cnt = zoneCounts[idx];
        const pct = totalHrSessions > 0 ? (zonePcts[idx] || 0) : 0;
        const barColor = pal.isDark ? pal.hrZones[idx] : zd.color;
        return `
            <div class="hrz-dist-row">
                <span>${zd.label}</span>
                <div class="sport-dist-track">
                    <div class="sport-dist-fill" style="width: ${pct}%; background: ${barColor};"></div>
                </div>
                <span>${cnt} (${pct}%)</span>
            </div>
        `;
    }).join("");

    container.innerHTML = `
        ${sportsHtml}
        <div class="hr-zone-dist-block">
            <span class="hr-zone-dist-title">Distribusi Sesi per Zona HR (Avg HR)</span>
            <div class="hr-zone-dist-bars">
                ${hrRowsHtml}
            </div>
        </div>
    `;
}

// -----------------------------------------------------------------------------
// 7. AI Coach Diagnostic Filter & Weekly Master Blueprint Checklist
// -----------------------------------------------------------------------------

function setupDiagnosticFilters() {
    const pillsWrap = document.getElementById("diagnosticFilterPills");
    if (!pillsWrap || typeof pillsWrap.querySelectorAll !== "function") return;
    const pills = pillsWrap.querySelectorAll(".diag-filter-pill");
    pills.forEach(pill => {
        pill.addEventListener("click", () => {
            pills.forEach(p => p.classList && p.classList.remove("active"));
            if (pill.classList) pill.classList.add("active");
            diagnosticFilterMode = (pill.dataset && pill.dataset.diagFilter) || "all";
            applyDiagnosticFilter(diagnosticFilterMode);
        });
    });
}

function applyDiagnosticFilter(filterMode) {
    const grid = document.getElementById("insightsGrid");
    if (!grid || typeof grid.querySelectorAll !== "function") return;
    const cards = grid.querySelectorAll(".insight-card");
    if (!cards) return;

    cards.forEach(card => {
        let visible = true;
        if (filterMode === "high") {
            visible = card.classList && card.classList.contains("priority-high");
        } else if (filterMode === "cardio_steps") {
            visible = card.dataset && card.dataset.diagGroup === "cardio_steps";
        }
        if (card.style) {
            card.style.display = visible ? "" : "none";
        }
    });
}

const WEEKLY_CHECKS_STORAGE_KEY = "garmin_weekly_checks_v1";

function readWeeklyChecks() {
    try {
        if (typeof localStorage === "undefined") return {};
        const raw = localStorage.getItem(WEEKLY_CHECKS_STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === "object") ? parsed : {};
    } catch (e) {
        return {};
    }
}

function writeWeeklyChecks(map) {
    try {
        if (typeof localStorage === "undefined") return;
        localStorage.setItem(WEEKLY_CHECKS_STORAGE_KEY, JSON.stringify(map));
    } catch (e) {
        // Ignore storage quota or file:// restrictions
    }
}

function setupWeeklyBlueprintChecklist() {
    const buttons = document.querySelectorAll(".day-check-btn[data-day-check]");
    if (!buttons || buttons.length === 0) return;

    buttons.forEach(btn => {
        btn.addEventListener("click", () => {
            const idx = btn.dataset ? btn.dataset.dayCheck : null;
            if (!idx) return;
            const checks = readWeeklyChecks();
            checks[idx] = !checks[idx];
            writeWeeklyChecks(checks);
            syncWeeklyBlueprintUI();
        });
    });

    syncWeeklyBlueprintUI();
}

function syncWeeklyBlueprintUI() {
    const cards = document.querySelectorAll(".day-plan-card[data-day-index]");
    if (!cards || cards.length === 0) return;

    const jsDay = new Date().getDay(); // Sun=0, Mon=1..Sat=6
    const todayIdx = String(jsDay === 0 ? 7 : jsDay);
    const checks = readWeeklyChecks();

    cards.forEach(card => {
        const idx = card.dataset ? card.dataset.dayIndex : null;
        if (!idx) return;
        const isToday = idx === todayIdx;
        const isChecked = Boolean(checks[idx]);
        if (card.classList) {
            card.classList.toggle("is-today", isToday);
            card.classList.toggle("is-checked", isChecked);
        }
        if (typeof card.querySelector === "function") {
            const btn = card.querySelector(".day-check-btn");
            if (btn) {
                btn.setAttribute("aria-pressed", isChecked ? "true" : "false");
                btn.textContent = isChecked ? "Selesai" : "Tandai Selesai";
            }
        }
    });
}

// -----------------------------------------------------------------------------
// 8. Export Telemetry JSON Snapshot, Status Toast & Global Keyboard Shortcuts
// -----------------------------------------------------------------------------

function showDashboardToast(message) {
    const toast = document.getElementById("dashboardToast");
    if (!toast) return;
    toast.textContent = message;
    if (toast.classList) {
        toast.classList.add("is-visible");
    }
    if (toastTimer && typeof clearTimeout === "function") {
        clearTimeout(toastTimer);
    }
    if (typeof setTimeout === "function") {
        toastTimer = setTimeout(() => {
            if (toast.classList) toast.classList.remove("is-visible");
        }, 2800);
    }
}

function setupExportSnapshot() {
    const exportBtn = document.getElementById("exportSnapshotBtn");
    if (!exportBtn) return;

    exportBtn.addEventListener("click", () => {
        if (!dashboardData) {
            showDashboardToast("Data telemetri belum dimuat.");
            return;
        }

        const latestDay = (dashboardData.daily_history && dashboardData.daily_history[0]) || {};
        const dateTag = latestDay.calendar_date || formatLocalDateYMD(new Date());
        const summary = {
            exported_at: new Date().toISOString(),
            generated_at: dashboardData.generated_at || null,
            latest_sync: dashboardData.latest_sync || null,
            performance_metrics: dashboardData.performance_metrics || {},
            latest_day: latestDay,
            recent_7_days: (dashboardData.daily_history || []).slice(0, 7),
            recent_10_activities: (dashboardData.activities || []).slice(0, 10)
        };

        try {
            if (
                typeof Blob !== "undefined" &&
                typeof URL !== "undefined" &&
                typeof URL.createObjectURL === "function" &&
                document.body &&
                typeof document.body.appendChild === "function"
            ) {
                const jsonStr = JSON.stringify(summary, null, 2);
                const blob = new Blob([jsonStr], { type: "application/json" });
                const objUrl = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = objUrl;
                a.download = `garmin-telemetry-summary-${dateTag}.json`;
                if (a.style) a.style.display = "none";
                document.body.appendChild(a);
                if (typeof a.click === "function") a.click();
                if (typeof a.remove === "function") a.remove();
                if (typeof URL.revokeObjectURL === "function" && typeof setTimeout === "function") {
                    setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
                }
            }
            showDashboardToast(`Ringkasan telemetri (${DashboardFormatters.formatDateIndo(dateTag)}) berhasil diekspor.`);
        } catch (err) {
            showDashboardToast("Gagal mengekspor ringkasan telemetri.");
        }
    });
}

function setupGlobalKeyboardShortcuts() {
    if (typeof document === "undefined" || typeof document.addEventListener !== "function") return;
    document.addEventListener("keydown", (e) => {
        if (!e || e.ctrlKey || e.metaKey || e.altKey) return;
        const target = e.target;
        const tag = target && target.tagName ? String(target.tagName).toUpperCase() : "";
        if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
        if (isActivityModalOpen()) return;

        if (e.key === "1") {
            switchToTab("tab-overview");
        } else if (e.key === "2") {
            switchToTab("tab-insights");
        } else if (e.key === "3") {
            switchToTab("tab-performance");
        } else if (e.key === "/") {
            if (typeof e.preventDefault === "function") e.preventDefault();
            switchToTab("tab-overview");
            const searchInput = document.getElementById("activitySearchInput");
            if (searchInput && typeof searchInput.focus === "function") {
                searchInput.focus();
            }
        }
    });
}

// =============================================================================
// 5-PILLAR UI RENDERERS, OFFLINE SVG BUILDERS & DAILY JOURNAL CONTROLLERS
// =============================================================================

function formatMinutesHM(totalMin) {
    if (totalMin === null || totalMin === undefined || !Number.isFinite(Number(totalMin))) return "--";
    const mRound = Math.round(Number(totalMin));
    if (mRound === 0) return "0m";
    const sign = mRound < 0 ? "-" : "";
    const formatted = DashboardFormatters.formatDuration(Math.abs(mRound) * 60, "compact");
    return `${sign}${formatted}`;
}

function toneClassFromToken(colorToken) {
    if (!colorToken) return "tone-fjord";
    const s = String(colorToken);
    if (s.includes("pine")) return "tone-pine";
    if (s.includes("ochre")) return "tone-ochre";
    if (s.includes("oxblood")) return "tone-oxblood";
    if (s.includes("terracotta")) return "tone-terracotta";
    return "tone-fjord";
}

function hexFromColorToken(colorToken) {
    const isDark = isWhoopDarkTheme();
    if (!colorToken) return isDark ? "#38a9ea" : "#1a5470";
    const s = String(colorToken);
    if (s.includes("pine")) return isDark ? "#22d37c" : "#135e42";
    if (s.includes("ochre")) return isDark ? "#f2cc26" : "#854b07";
    if (s.includes("oxblood")) return isDark ? "#ff6b7c" : "#a61f31";
    if (s.includes("terracotta")) return isDark ? "#f08050" : "#9e3b18";
    if (s.includes("bronze")) return isDark ? "#c4b8a6" : "#574e42";
    return isDark ? "#38a9ea" : "#1a5470";
}

function setPillTone(el, toneClass) {
    if (!el || !el.classList) return;
    el.classList.remove("tone-pine", "tone-ochre", "tone-oxblood", "tone-fjord", "tone-terracotta");
    if (toneClass) el.classList.add(toneClass);
}

function safeLSGet(key, fallback = null) {
    try {
        if (typeof localStorage === "undefined") return fallback;
        const v = localStorage.getItem(key);
        return v !== null ? v : fallback;
    } catch (_) {
        return fallback;
    }
}

function safeLSSet(key, value) {
    try {
        if (typeof localStorage !== "undefined") localStorage.setItem(key, String(value));
    } catch (_) {}
}

function applyWhoopTheme(theme) {
    const isDark = theme === "whoop-dark";
    if (typeof document !== "undefined" && document.documentElement) {
        if (isDark && typeof document.documentElement.setAttribute === "function") {
            document.documentElement.setAttribute("data-theme", "whoop-dark");
        } else if (!isDark && typeof document.documentElement.removeAttribute === "function") {
            document.documentElement.removeAttribute("data-theme");
        }
    }
    if (typeof document !== "undefined" && typeof document.querySelector === "function") {
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme && typeof metaTheme.setAttribute === "function") {
            metaTheme.setAttribute("content", isDark ? "#0f1318" : "#f4efe6");
        }
    }
    const btn = typeof document !== "undefined" ? document.getElementById("themeToggleBtn") : null;
    const lbl = typeof document !== "undefined" ? document.getElementById("themeToggleLabel") : null;
    const iconSvg = typeof document !== "undefined"
        ? (document.getElementById("themeToggleIcon") || (btn && typeof btn.querySelector === "function" ? btn.querySelector("svg") : null))
        : null;
    if (btn && typeof btn.setAttribute === "function") {
        btn.setAttribute("aria-pressed", isDark ? "true" : "false");
    }
    if (lbl) lbl.textContent = isDark ? "Sandstone Light" : "WHOOP Dark";
    if (iconSvg) {
        iconSvg.innerHTML = isDark
            ? '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>'
            : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
    }
    const pal = getThemePalette();
    if (typeof Chart !== "undefined" && Chart.defaults) {
        Chart.defaults.color = pal.textSecondary;
        if ("borderColor" in Chart.defaults) {
            Chart.defaults.borderColor = pal.gridColor;
        }
    }
    syncOverflowMobileControls();
}

function renderWhoopCycleBar(res) {
    const sel = document.getElementById("cycleDateSelect");
    const prevBtn = document.getElementById("cyclePrevDayBtn");
    const nextBtn = document.getElementById("cycleNextDayBtn");
    if (!sel || !res || !res.recovery || !Array.isArray(res.recovery.chronological)) return;
    const dates = res.recovery.chronological.map(r => r.calendar_date).filter(Boolean);
    if (dates.length === 0) return;

    const activeDate = (selectedCycleDate && dates.includes(selectedCycleDate))
        ? selectedCycleDate
        : (res.latestDate && dates.includes(res.latestDate) ? res.latestDate : dates[dates.length - 1]);

    const optionsHtml = [...dates].reverse().map(d =>
        `<option value="${escapeHtml(d)}"${d === activeDate ? " selected" : ""}>${escapeHtml(DashboardFormatters.formatDateIndo(d))}</option>`
    ).join("");
    if (sel.innerHTML !== optionsHtml) sel.innerHTML = optionsHtml;
    sel.value = activeDate;

    const idx = dates.indexOf(activeDate);
    if (prevBtn) prevBtn.disabled = idx <= 0;
    if (nextBtn) nextBtn.disabled = idx >= dates.length - 1;
}

function renderWhoopSleepPlanner(res) {
    if (!res || !res.sleepCoaching || !GarminAnalyticsEngine.computeSleepPlanner) return;
    const dates = (res.recovery && Array.isArray(res.recovery.chronological))
        ? res.recovery.chronological.map(r => r.calendar_date).filter(Boolean)
        : [];
    const activeDate = (selectedCycleDate && dates.includes(selectedCycleDate)) ? selectedCycleDate : res.latestDate;
    const sleepRow = (activeDate && res.sleepCoaching.byDate && res.sleepCoaching.byDate[activeDate])
        ? res.sleepCoaching.byDate[activeDate]
        : res.sleepCoaching.latest;
    const plan = GarminAnalyticsEngine.computeSleepPlanner(
        sleepRow,
        dashboardData ? dashboardData.daily_history : [],
        { mode: selectedSleepPlannerMode, wakeTimeStr: selectedSleepPlannerWakeTime }
    );
    const btEl = document.getElementById("sleepPlannerBedtimeVal");
    const metaEl = document.getElementById("sleepPlannerInBedMeta");
    if (btEl) btEl.textContent = `${plan.recommendedBedtimeFormatted} WIB`;
    if (metaEl) {
        metaEl.textContent = `${plan.goalLabel} • Tidur: ${formatMinutesHM(plan.goalSleepMin)} + buffer ${plan.avgAwakeBufferMin}m (total ${formatMinutesHM(plan.totalInBedMin)})`;
    }
}

function renderWhoopPerformanceAssessment(res) {
    if (!res || !GarminAnalyticsEngine.computePerformanceAssessment) return;
    const activeDate = getActiveCycleDate();
    const pa = GarminAnalyticsEngine.computePerformanceAssessment(
        res,
        dashboardData ? dashboardData.daily_history : [],
        dashboardData ? dashboardData.performance_metrics : null,
        selectedPaWindow,
        activeDate
    );
    const rangeLblEl = document.getElementById("paWindowRangeLabel");
    if (rangeLblEl) {
        rangeLblEl.textContent = pa.dateRangeLabel
            ? `${pa.windowDays} Hari Terakhir (${pa.dateRangeLabel})`
            : `${pa.windowDays} Hari Terakhir`;
    }
    const paWrap = document.getElementById("paWindowToggle");
    if (paWrap && typeof paWrap.querySelectorAll === "function") {
        paWrap.querySelectorAll("[data-pa-window]").forEach(b => {
            const w = parseInt(b.getAttribute("data-pa-window"), 10) === 30 ? 30 : 7;
            b.classList.toggle("active", w === selectedPaWindow);
        });
    }
    const avgRecEl = document.getElementById("paAvgRecovery");
    const avgStrEl = document.getElementById("paAvgStrain");
    const paceEl = document.getElementById("paPaceBadge");
    if (avgRecEl) {
        avgRecEl.textContent = pa.avgRecovery !== null ? `${DashboardFormatters.formatNumber(pa.avgRecovery, 1)}%` : "--%";
        const tone = getScoreTone(pa.avgRecovery);
        avgRecEl.classList.remove("tone-pine", "tone-ochre", "tone-oxblood", "tone-fjord");
        avgRecEl.classList.add(tone.cssClass);
    }
    if (avgStrEl) avgStrEl.textContent = pa.avgStrain !== null ? DashboardFormatters.formatNumber(pa.avgStrain, 1) : "--";
    if (paceEl) {
        paceEl.textContent = pa.paceLabel;
        setPillTone(paceEl, toneClassFromToken(pa.paceTone));
    }

    const recBar = document.getElementById("paRecoveryBar");
    const recLeg = document.getElementById("paRecoveryLegend");
    if (recBar) {
        recBar.innerHTML = [
            `<div class="pa-seg pine" style="width:${pa.recoveryDist.pine.pct}%"></div>`,
            `<div class="pa-seg ochre" style="width:${pa.recoveryDist.ochre.pct}%"></div>`,
            `<div class="pa-seg oxblood" style="width:${pa.recoveryDist.oxblood.pct}%"></div>`
        ].join("");
    }
    if (recLeg) {
        recLeg.innerHTML = [
            `<span class="pa-legend-item"><i class="pa-dot pine"></i>Prime ${pa.recoveryDist.pine.pct}%</span>`,
            `<span class="pa-legend-item"><i class="pa-dot ochre"></i>Mod ${pa.recoveryDist.ochre.pct}%</span>`,
            `<span class="pa-legend-item"><i class="pa-dot oxblood"></i>Low ${pa.recoveryDist.oxblood.pct}%</span>`
        ].join("");
    }

    const strBar = document.getElementById("paStrainBar");
    const strLeg = document.getElementById("paStrainLegend");
    if (strBar) {
        strBar.innerHTML = [
            `<div class="pa-seg fjord" style="width:${pa.strainDist.restorative.pct}%"></div>`,
            `<div class="pa-seg pine" style="width:${pa.strainDist.moderate.pct}%"></div>`,
            `<div class="pa-seg terracotta" style="width:${pa.strainDist.high.pct}%"></div>`,
            `<div class="pa-seg oxblood" style="width:${pa.strainDist.all_out.pct}%"></div>`
        ].join("");
    }
    if (strLeg) {
        strLeg.innerHTML = [
            `<span class="pa-legend-item"><i class="pa-dot fjord"></i>Light ${pa.strainDist.restorative.pct}%</span>`,
            `<span class="pa-legend-item"><i class="pa-dot pine"></i>Mod ${pa.strainDist.moderate.pct}%</span>`,
            `<span class="pa-legend-item"><i class="pa-dot terracotta"></i>High ${pa.strainDist.high.pct}%</span>`,
            `<span class="pa-legend-item"><i class="pa-dot oxblood"></i>AllOut ${pa.strainDist.all_out.pct}%</span>`
        ].join("");
    }

    const deltaGrid = document.getElementById("paDeltaGrid");
    if (deltaGrid) {
        const fmtD = (v, unit) => v === null ? "--" : `${v > 0 ? "+" : ""}${DashboardFormatters.formatNumber(v, 1)} ${unit}`;
        const sleepPerfStr = pa.avgSleepPerf !== null ? `${DashboardFormatters.formatNumber(pa.avgSleepPerf, 1)}%` : "--";
        const restStr = pa.avgRestorative !== null ? `${DashboardFormatters.formatNumber(pa.avgRestorative, 1)}%` : "--";
        deltaGrid.innerHTML = [
            `<div class="pa-delta-item"><span>HRV Delta</span><strong>${fmtD(pa.hrvDelta, "ms")}</strong></div>`,
            `<div class="pa-delta-item"><span>RHR Delta</span><strong>${fmtD(pa.rhrDelta, "bpm")}</strong></div>`,
            `<div class="pa-delta-item"><span>Sleep Perf</span><strong>${sleepPerfStr}</strong></div>`,
            `<div class="pa-delta-item"><span>Restorative</span><strong>${restStr}</strong></div>`
        ].join("");
    }
}

function setupWhoopEditionControls() {
    selectedRecoveryModel = safeLSGet("whoop_recovery_model", "whoop_pure") === "hybrid" ? "hybrid" : "whoop_pure";
    selectedSleepPlannerMode = safeLSGet("whoop_sleep_mode", "peak");
    selectedSleepPlannerWakeTime = safeLSGet("whoop_sleep_wake", "06:00");
    applyWhoopTheme(safeLSGet("whoop_theme", "sandstone"));

    const themeBtn = document.getElementById("themeToggleBtn");
    if (themeBtn) {
        themeBtn.addEventListener("click", () => {
            const cur = safeLSGet("whoop_theme", "sandstone");
            const next = cur === "whoop-dark" ? "sandstone" : "whoop-dark";
            safeLSSet("whoop_theme", next);
            applyWhoopTheme(next);
            if (dashboardData) {
                renderChartsOverview();
                const hist = Array.isArray(dashboardData.daily_history) ? dashboardData.daily_history : [];
                const activeDt = getActiveCycleDate();
                const anchorIdx = activeDt ? hist.findIndex(d => d && d.calendar_date === activeDt) : 0;
                renderKPISparklines(anchorIdx >= 0 ? hist.slice(anchorIdx) : hist);
                renderTrainingAnalytics();
                renderAICoachIntelligence();
                renderFivePillarsUI();
            }
        });
    }

    const cycleSel = document.getElementById("cycleDateSelect");
    const prevBtn = document.getElementById("cyclePrevDayBtn");
    const nextBtn = document.getElementById("cycleNextDayBtn");
    const todayBtn = document.getElementById("cycleTodayBtn");

    const stepDate = (delta) => {
        if (!latestAnalyticsResult || !latestAnalyticsResult.recovery) return;
        const dates = latestAnalyticsResult.recovery.chronological.map(r => r.calendar_date).filter(Boolean);
        if (!dates.length) return;
        const cur = (selectedCycleDate && dates.includes(selectedCycleDate)) ? selectedCycleDate : dates[dates.length - 1];
        const nextIdx = Math.max(0, Math.min(dates.length - 1, dates.indexOf(cur) + delta));
        setSelectedCycleDate(dates[nextIdx]);
    };
    if (cycleSel) cycleSel.addEventListener("change", (e) => { setSelectedCycleDate(e.target.value); });
    if (prevBtn) prevBtn.addEventListener("click", () => stepDate(-1));
    if (nextBtn) nextBtn.addEventListener("click", () => stepDate(1));
    if (todayBtn) todayBtn.addEventListener("click", () => { setSelectedCycleDate(null); });

    const modelWrap = document.getElementById("recoveryModelToggle");
    if (modelWrap) {
        modelWrap.addEventListener("click", (e) => {
            if (e && typeof e.stopPropagation === "function") e.stopPropagation();
        });
        const btns = modelWrap.querySelectorAll("[data-rec-model]");
        btns.forEach(b => {
            b.classList.toggle("active", b.getAttribute("data-rec-model") === selectedRecoveryModel);
            b.addEventListener("click", (e) => {
                if (e && typeof e.stopPropagation === "function") e.stopPropagation();
                selectedRecoveryModel = b.getAttribute("data-rec-model") === "hybrid" ? "hybrid" : "whoop_pure";
                safeLSSet("whoop_recovery_model", selectedRecoveryModel);
                btns.forEach(x => x.classList.toggle("active", x === b));
                latestAnalyticsResult = null;
                renderFivePillarsUI();
            });
        });
    }

    const sleepWrap = document.getElementById("sleepPlannerModePills");
    if (sleepWrap) {
        const btns = sleepWrap.querySelectorAll("[data-sleep-mode]");
        btns.forEach(b => {
            b.classList.toggle("active", b.getAttribute("data-sleep-mode") === selectedSleepPlannerMode);
            b.addEventListener("click", () => {
                selectedSleepPlannerMode = b.getAttribute("data-sleep-mode") || "peak";
                safeLSSet("whoop_sleep_mode", selectedSleepPlannerMode);
                btns.forEach(x => x.classList.toggle("active", x === b));
                if (latestAnalyticsResult) renderWhoopSleepPlanner(latestAnalyticsResult);
            });
        });
    }
    const wakeInput = document.getElementById("sleepPlannerWakeInput");
    if (wakeInput) {
        wakeInput.value = selectedSleepPlannerWakeTime;
        wakeInput.addEventListener("change", (e) => {
            if (e.target.value) {
                selectedSleepPlannerWakeTime = e.target.value;
                safeLSSet("whoop_sleep_wake", selectedSleepPlannerWakeTime);
                if (latestAnalyticsResult) renderWhoopSleepPlanner(latestAnalyticsResult);
            }
        });
    }

    const paWrap = document.getElementById("paWindowToggle");
    if (paWrap) {
        const btns = paWrap.querySelectorAll("[data-pa-window]");
        btns.forEach(b => {
            const w = parseInt(b.getAttribute("data-pa-window"), 10) === 30 ? 30 : 7;
            b.classList.toggle("active", w === selectedPaWindow);
            b.addEventListener("click", () => {
                selectedPaWindow = parseInt(b.getAttribute("data-pa-window"), 10) === 30 ? 30 : 7;
                btns.forEach(x => x.classList.toggle("active", x === b));
                if (latestAnalyticsResult) renderWhoopPerformanceAssessment(latestAnalyticsResult);
            });
        });
    }
}

function renderFivePillarsUI() {
    if (!dashboardData || typeof GarminAnalyticsEngine === "undefined") return;
    const res = latestAnalyticsResult || GarminAnalyticsEngine.analyzeAll(dashboardData, null, {
        rangeDays: currentRange,
        recoveryMode: selectedRecoveryModel
    });
    latestAnalyticsResult = res;

    renderWhoopCycleBar(res);
    renderPhysiologyCommandDeck(res);
    renderSleepCoachingPanel(res);
    renderWhoopSleepPlanner(res);
    renderHealthMonitorSection(res);
    renderStrainRecoverySection(res);
    renderDailyJournalSection(res);
    renderPerformanceAzmPill(res);
    renderWhoopPerformanceAssessment(res);
}

function renderPhysiologyCommandDeck(res) {
    if (!res) return;

    // 1. Recovery Score Ring (follows selectedCycleDate if set)
    const activeCycleRec = (selectedCycleDate && res.recovery && res.recovery.byDate && res.recovery.byDate[selectedCycleDate])
        ? res.recovery.byDate[selectedCycleDate]
        : null;
    const rec = activeCycleRec || (res.recovery && res.recovery.latest ? res.recovery.latest : null);
    const scoreVal = rec && rec.score !== null && rec.score !== undefined ? Math.round(Number(rec.score)) : null;
    const scoreEl = document.getElementById("cmdRecoveryScore");
    const arcEl = document.getElementById("cmdRecoveryRingArc");
    const badgeEl = document.getElementById("cmdRecoveryBadge");
    const pendingEl = document.getElementById("cmdSleepPendingBadge");
    const verdictEl = document.getElementById("cmdRecoveryVerdict");

    if (scoreEl) {
        scoreEl.textContent = scoreVal !== null ? String(scoreVal) : "-";
        const unitEl = scoreEl.parentElement ? scoreEl.parentElement.querySelector(".cmd-ring-unit") : null;
        if (unitEl && unitEl.style) {
            unitEl.style.display = scoreVal !== null ? "" : "none";
        }
    }
    if (arcEl) {
        const circumference = 314.16;
        const pct = scoreVal !== null ? Math.max(0, Math.min(100, scoreVal)) / 100 : 0;
        const offset = Number((circumference * (1 - pct)).toFixed(2));
        arcEl.setAttribute("stroke-dashoffset", String(offset));
        const arcHex = (rec && rec.zone)
            ? (rec.zone.colorToken ? hexFromColorToken(rec.zone.colorToken) : (rec.zone.hex || hexFromColorToken("--accent-pine")))
            : hexFromColorToken("--accent-fjord");
        if (arcEl.style) arcEl.style.stroke = arcHex;
    }

    const comps = rec && rec.components ? rec.components : {};
    const missingInputs = [];
    if (!comps.hrv || !comps.hrv.available) missingInputs.push("HRV");
    if (!comps.rhr || !comps.rhr.available) missingInputs.push("RHR");
    if (!comps.sleep || !comps.sleep.available) missingInputs.push("Tidur");
    if (!comps.bb || !comps.bb.available) missingInputs.push("Body Battery bangun");

    if (badgeEl) {
        if (scoreVal !== null) {
            const tone = getScoreTone(scoreVal);
            badgeEl.textContent = tone.label;
            setPillTone(badgeEl, tone.cssClass);
        } else {
            badgeEl.textContent = "Data Tidak Lengkap";
            setPillTone(badgeEl, "tone-fjord");
        }
    }
    const estimasiBadgeEl = document.getElementById("recoveryEstimasiBadge");
    if (estimasiBadgeEl) {
        const isHybrid = selectedRecoveryModel === "hybrid";
        estimasiBadgeEl.textContent = isHybrid ? "Estimasi Garmin Hub (Hybrid)" : "Estimasi Garmin Hub";
    }
    if (pendingEl && pendingEl.style) {
        pendingEl.style.display = (rec && rec.sleepPendingSync) ? "inline-block" : "none";
    }
    if (verdictEl) {
        if (scoreVal !== null && rec && rec.zone && rec.zone.label) {
            verdictEl.textContent = rec.zone.label;
        } else {
            verdictEl.textContent = missingInputs.length > 0
                ? `Data Tidak Lengkap — ${missingInputs.join(", ")} belum tersedia`
                : "Data Tidak Lengkap — menunggu data pemulihan harian";
        }
    }

    const hrvChip = document.getElementById("cmdContribHrv");
    const rhrChip = document.getElementById("cmdContribRhr");
    const sleepChip = document.getElementById("cmdContribSleep");
    const bbChip = document.getElementById("cmdContribBb");

    if (hrvChip) {
        hrvChip.textContent = DashboardFormatters.formatBiometric(
            "hrv",
            (comps.hrv && comps.hrv.available) ? comps.hrv.value : null
        );
    }
    if (rhrChip) {
        rhrChip.textContent = DashboardFormatters.formatBiometric(
            "rhr",
            (comps.rhr && comps.rhr.available) ? comps.rhr.value : null
        );
    }
    if (sleepChip) {
        sleepChip.textContent = DashboardFormatters.formatBiometric(
            "sleep",
            (comps.sleep && comps.sleep.available) ? comps.sleep.score : null
        );
    }
    if (bbChip) {
        bbChip.textContent = DashboardFormatters.formatBiometric(
            "bb",
            (comps.bb && comps.bb.available) ? comps.bb.value : null
        );
    }

    // 2. Day Strain & Optimal Target Band + AZM (follows selectedCycleDate if set)
    const activeCycleStrain = (selectedCycleDate && res.strainAzm && res.strainAzm.byDate && res.strainAzm.byDate[selectedCycleDate])
        ? res.strainAzm.byDate[selectedCycleDate]
        : null;
    const strainLatest = activeCycleStrain || (res.strainAzm && res.strainAzm.latest ? res.strainAzm.latest : null);
    const dayStrain = strainLatest && strainLatest.dayStrain !== null && strainLatest.dayStrain !== undefined
        ? Number(strainLatest.dayStrain)
        : 0;
    const optRange = (scoreVal !== null && strainLatest && strainLatest.optimalRange)
        ? strainLatest.optimalRange
        : (scoreVal !== null ? GarminAnalyticsEngine.computeOptimalStrainRange(scoreVal, dayStrain) : null);

    const strainValEl = document.getElementById("cmdDayStrain");
    if (strainValEl) strainValEl.textContent = DashboardFormatters.formatNumber(dayStrain, 1);

    const strainBadgeEl = document.getElementById("cmdStrainStatusBadge");
    if (strainBadgeEl) {
        if (optRange) {
            strainBadgeEl.textContent = optRange.statusLabel || "Target Harian";
            setPillTone(strainBadgeEl, toneClassFromToken(optRange.colorToken));
        } else {
            strainBadgeEl.textContent = "Data Belum Lengkap";
            setPillTone(strainBadgeEl, "tone-fjord");
        }
    }

    const optTextEl = document.getElementById("cmdOptimalStrainText");
    if (optTextEl) {
        optTextEl.textContent = optRange
            ? `Optimal: ${DashboardFormatters.formatNumber(optRange.min, 1)}–${DashboardFormatters.formatNumber(optRange.max, 1)}`
            : "Target Optimal: Belum Tersedia (data pemulihan belum lengkap)";
    }

    const bandEl = document.getElementById("cmdOptimalStrainBand");
    if (bandEl && bandEl.style) {
        if (optRange) {
            bandEl.style.display = "";
            const leftPct = Math.max(0, Math.min(100, (optRange.min / 21.0) * 100));
            const widthPct = Math.max(2, Math.min(100 - leftPct, ((optRange.max - optRange.min) / 21.0) * 100));
            bandEl.style.left = `${leftPct.toFixed(1)}%`;
            bandEl.style.width = `${widthPct.toFixed(1)}%`;
        } else {
            bandEl.style.display = "none";
        }
    }
    const fillEl = document.getElementById("cmdStrainFill");
    const markerEl = document.getElementById("cmdStrainMarker");
    const strainPct = Math.max(0, Math.min(100, (dayStrain / 21.0) * 100));
    if (fillEl && fillEl.style) fillEl.style.width = `${strainPct.toFixed(1)}%`;
    if (markerEl && markerEl.style) markerEl.style.left = `${strainPct.toFixed(1)}%`;

    const coachHintEl = document.getElementById("cmdStrainCoachHint");
    if (coachHintEl && GarminAnalyticsEngine.computeStrainWorkoutCoach) {
        const coach = GarminAnalyticsEngine.computeStrainWorkoutCoach(
            dayStrain,
            optRange,
            strainLatest ? strainLatest.rawLoad : null,
            rec
        );
        coachHintEl.textContent = `${coach.headline} — ${coach.guidance}`;
    }

    const azmTodayEl = document.getElementById("cmdAzmToday");
    const azmWeekEl = document.getElementById("cmdAzmWeek");
    const azmRollEl = document.getElementById("cmdAzmRolling7");
    const weeklyAzm = res.strainAzm && res.strainAzm.weeklyAzm ? res.strainAzm.weeklyAzm : null;

    if (azmTodayEl) azmTodayEl.textContent = `Hari Ini: ${strainLatest ? strainLatest.azmDay : 0} AZM`;
    if (azmWeekEl) azmWeekEl.textContent = weeklyAzm ? `Minggu Ini: ${weeklyAzm.currentWeekAzm} / 150 AZM` : "Minggu Ini: 0 / 150 AZM";
    if (azmRollEl) azmRollEl.textContent = weeklyAzm ? `7 Hari Terakhir: ${weeklyAzm.rolling7Azm} AZM` : "7 Hari Terakhir: 0 AZM";

    // 3. Sleep Coaching Summary (follows selectedCycleDate if set)
    const activeCycleSleep = (selectedCycleDate && res.sleepCoaching && res.sleepCoaching.byDate && res.sleepCoaching.byDate[selectedCycleDate])
        ? res.sleepCoaching.byDate[selectedCycleDate]
        : null;
    const sleepLatest = activeCycleSleep || (res.sleepCoaching && res.sleepCoaching.latest ? res.sleepCoaching.latest : null);
    const sleepPerfEl = document.getElementById("cmdSleepPerfVal");
    const sleepBadgeEl = document.getElementById("cmdSleepPerfBadge");
    const tonightEl = document.getElementById("cmdSleepNeededTonight");
    const debtEl = document.getElementById("cmdSleepDebt");
    const consEl = document.getElementById("cmdSleepConsistency");
    const consSubEl = document.getElementById("cmdSleepConsistencySub");

    const perfPct = sleepLatest && sleepLatest.sleepPerfPct !== null && sleepLatest.sleepPerfPct !== undefined
        ? Math.round(sleepLatest.sleepPerfPct)
        : null;
    if (sleepPerfEl) {
        sleepPerfEl.textContent = perfPct !== null ? String(perfPct) : "--";
        const sleepUnitEl = sleepPerfEl.parentElement ? sleepPerfEl.parentElement.querySelector(".cmd-big-unit") : null;
        if (sleepUnitEl) {
            sleepUnitEl.textContent = perfPct !== null ? "% kebutuhan tidur" : "%";
        }
    }
    if (sleepBadgeEl) {
        const cat = sleepLatest && sleepLatest.sleepPerfCategory
            ? sleepLatest.sleepPerfCategory
            : GarminAnalyticsEngine.getSleepPerfCategory(perfPct);
        sleepBadgeEl.textContent = cat.label || "--";
        setPillTone(sleepBadgeEl, toneClassFromToken(cat.colorToken));
    }
    const tonightMin = (sleepLatest && sleepLatest.sleepNeededTonightMin !== undefined && sleepLatest.sleepNeededTonightMin !== null)
        ? sleepLatest.sleepNeededTonightMin
        : (res.sleepCoaching ? res.sleepCoaching.tonightNeededMin : 450);
    if (tonightEl) tonightEl.textContent = formatMinutesHM(tonightMin);
    if (debtEl) debtEl.textContent = sleepLatest ? formatMinutesHM(sleepLatest.sleepDebtMin) : "0m";
    if (consEl) {
        consEl.textContent = (sleepLatest && sleepLatest.sleepConsistencyPct !== null && sleepLatest.sleepConsistencyPct !== undefined)
            ? `${Math.round(sleepLatest.sleepConsistencyPct)}%`
            : "--";
    }
    if (consSubEl) {
        consSubEl.textContent = (sleepLatest && sleepLatest.consistencyLabel)
            ? sleepLatest.consistencyLabel
            : "Menunggu data jadwal tidur";
    }

    // 4. Health Monitor & Journal Summary Card (follows selectedCycleDate if set)
    const activeCycleHm = (selectedCycleDate && res.healthMonitor && res.healthMonitor.byDate && res.healthMonitor.byDate[selectedCycleDate])
        ? res.healthMonitor.byDate[selectedCycleDate]
        : null;
    const hmLatest = activeCycleHm || (res.healthMonitor && res.healthMonitor.latest ? res.healthMonitor.latest : null);
    const hmStatusEl = document.getElementById("cmdHealthStatusBadge");
    const hmSummaryEl = document.getElementById("cmdHealthSummaryText");
    const hmMiniEl = document.getElementById("cmdHealthMetricsMini");

    if (hmLatest && hmLatest.summary) {
        if (hmStatusEl) {
            hmStatusEl.textContent = hmLatest.summary.statusLabel;
            setPillTone(hmStatusEl, toneClassFromToken(hmLatest.summary.colorToken));
        }
        if (hmSummaryEl) {
            hmSummaryEl.textContent = hmLatest.summary.availableCount === 0
                ? "Mengumpulkan minimal 5 hari baseline per metrik untuk aktivasi alarm deviasi."
                : `${hmLatest.summary.okCount} dari ${hmLatest.summary.availableCount} biometrik aktif berada dalam rentang normal pribadi.`;
        }
    }
    if (hmMiniEl && hmLatest && Array.isArray(hmLatest.metricsList)) {
        hmMiniEl.innerHTML = hmLatest.metricsList.map(m => {
            const valStr = m.value !== null ? `${m.value}${m.unit === "%" ? "%" : ""}` : "-";
            const tone = toneClassFromToken(m.colorToken);
            return `<span class="cmd-hm-chip ${m.status === "ok" || m.status === "warning" || m.status === "out_of_range" ? tone : ""}">${escapeHtml(m.label)}: ${escapeHtml(valStr)}</span>`;
        }).join("");
    }
}

function buildSleepDebtOfflineSvg(rows14) {
    const rows = Array.isArray(rows14) ? rows14 : [];
    if (rows.length === 0) return buildSvgEmptyChart("Sleep Debt 14 Hari", "Belum ada riwayat tidur");
    const pal = getThemePalette();

    const balances = rows.map(r => {
        const actual = svgSafeNum(r && r.sleepActualMin);
        return actual !== null ? Math.round(actual - 450) : null;
    });
    const debts = rows.map(r => {
        const debt = svgSafeNum(r && r.sleepDebtMin);
        return debt !== null ? Math.max(0, Math.round(debt)) : 0;
    });

    const maxAbsBal = Math.max(60, ...balances.map(b => b !== null ? Math.abs(b) : 0));
    const maxDebt = Math.max(120, ...debts);

    const w = 560, h = 190, pad = { top: 26, right: 44, bottom: 24, left: 46 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const zeroY = svgCoord(pad.top + plotH / 2);
    const slot = plotW / Math.max(1, rows.length);
    const barW = Math.max(4, Math.min(24, slot * 0.62));
    const labels = rows.map(r => formatDateLabel(r && r.calendar_date));

    const axes = buildOfflineSeriesAxes(w, h, pad, -maxAbsBal, maxAbsBal, labels, [
        { label: "Surplus (+m)", color: pal.pine },
        { label: "Defisit (-m)", color: pal.oxblood },
        { label: "Sleep Debt (m)", color: pal.fjord }
    ]);

    const bars = rows.map((_, i) => {
        const bal = balances[i];
        if (bal === null) return "";
        const x = svgCoord(pad.left + i * slot + (slot - barW) / 2);
        const bh = svgCoord((Math.abs(bal) / maxAbsBal) * (plotH / 2));
        if (bal >= 0) {
            return `<rect x="${x}" y="${svgCoord(zeroY - bh)}" width="${svgCoord(barW)}" height="${bh}" rx="2" fill="${pal.pine}"/>`;
        }
        return `<rect x="${x}" y="${zeroY}" width="${svgCoord(barW)}" height="${bh}" rx="2" fill="${pal.oxblood}"/>`;
    }).join("");

    const debtPts = debts.map((d, i) => {
        const x = svgCoord(pad.left + i * slot + slot / 2);
        const y = svgCoord(pad.top + plotH - (Math.min(maxDebt, Math.max(0, d)) / maxDebt) * plotH);
        return `${x},${y}`;
    });

    return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sleep Debt 14 Hari">
        <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
        ${axes}
        <line x1="${pad.left}" y1="${zeroY}" x2="${pad.left + plotW}" y2="${zeroY}" stroke="${pal.zeroLineColor}" stroke-width="1"/>
        ${bars}
        ${debtPts.length >= 2 ? `<polyline points="${debtPts.join(" ")}" fill="none" stroke="${pal.fjord}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
    </svg>`;
}

function renderSleepCoachingPanel(res) {
    if (!res || !res.sleepCoaching) return;
    const sc = res.sleepCoaching;
    const activeDate = getActiveCycleDate();
    const targetRow = (sc.byDate && activeDate && sc.byDate[activeDate])
        ? sc.byDate[activeDate]
        : (sc.latest || null);

    const tonightEl = document.getElementById("sleepCoachingTonightVal");
    const debtEl = document.getElementById("sleepCoachingDebtVal");
    const consLabelEl = document.getElementById("sleepCoachingConsistencyLabel");
    const consValEl = document.getElementById("sleepCoachingConsistencyVal");

    const tonightMin = (targetRow && targetRow.sleepNeededTonightMin !== undefined && targetRow.sleepNeededTonightMin !== null)
        ? targetRow.sleepNeededTonightMin
        : sc.tonightNeededMin;
    if (tonightEl) tonightEl.textContent = formatMinutesHM(tonightMin);
    if (debtEl) debtEl.textContent = targetRow ? formatMinutesHM(targetRow.sleepDebtMin) : "0m";
    if (consLabelEl) {
        consLabelEl.textContent = (targetRow && targetRow.consistencyMode === "duration_fallback")
            ? "Konsistensi Durasi"
            : "Konsistensi Jadwal";
    }
    if (consValEl) {
        consValEl.textContent = (targetRow && targetRow.sleepConsistencyPct !== null && targetRow.sleepConsistencyPct !== undefined)
            ? `${Math.round(targetRow.sleepConsistencyPct)}%`
            : "--";
    }

    const rows14 = (sc.chronological || [])
        .filter(d => !activeDate || (d && (d.calendar_date || d.date) && (d.calendar_date || d.date) <= activeDate))
        .slice(-14);
    const canvas = document.getElementById("sleepDebtChart");
    if (!canvas) return;

    if (typeof Chart === "undefined") {
        if (sleepDebtChart) { sleepDebtChart.destroy(); sleepDebtChart = null; }
        showChartOfflineFallback(canvas, buildSleepDebtOfflineSvg(rows14));
        return;
    }
    hideChartOfflineFallback(canvas);

    const pal = getThemePalette();
    const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : canvas;
    const labels = rows14.map(r => formatDateLabel(r.calendar_date));
    const balanceData = rows14.map(r => (r.sleepActualMin !== null && r.sleepActualMin !== undefined)
        ? Math.round(r.sleepActualMin - 450)
        : null);
    const neutralBar = pal.isDark ? "rgba(235, 241, 245, 0.08)" : "rgba(25,33,28,0.08)";
    const posBar = pal.isDark ? "rgba(34, 211, 124, 0.78)" : "rgba(19, 94, 66, 0.78)";
    const negBar = pal.isDark ? "rgba(255, 107, 124, 0.78)" : "rgba(166, 31, 49, 0.78)";
    const barColors = balanceData.map(v => v === null ? neutralBar : (v >= 0 ? posBar : negBar));
    const debtData = rows14.map(r => r.sleepDebtMin !== null && r.sleepDebtMin !== undefined ? Math.round(r.sleepDebtMin) : 0);

    const compact = isCompactViewport();
    const veryNarrow = isVeryNarrowViewport();
    if (sleepDebtChart) sleepDebtChart.destroy();

    sleepDebtChart = new Chart(ctx, {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Surplus / Defisit Malam (mnt vs 7.5j)",
                    data: balanceData,
                    backgroundColor: barColors,
                    borderRadius: 4,
                    yAxisID: "y",
                    order: 2
                },
                {
                    label: "Akumulasi Sleep Debt (mnt)",
                    data: debtData,
                    type: "line",
                    borderColor: pal.fjord,
                    backgroundColor: pal.fjordFill,
                    borderWidth: 2.2,
                    tension: 0.3,
                    pointRadius: 2.5,
                    fill: false,
                    yAxisID: "y1",
                    order: 1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            plugins: {
                legend: { position: "top", labels: { boxWidth: compact ? 10 : 12, font: { size: compact ? 10 : 11 }, color: pal.textSecondary } },
                tooltip: { ...pal.tooltip }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: compact
                        ? { maxTicksLimit: 6, maxRotation: 0, autoSkip: true, font: { size: 10 }, color: pal.textSecondary }
                        : { color: pal.textSecondary }
                },
                y: {
                    position: "left",
                    title: { display: !veryNarrow, text: "Surplus / Defisit (mnt)", color: pal.textSecondary },
                    ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
                    grid: { color: pal.gridColor }
                },
                y1: {
                    position: "right",
                    min: 0,
                    title: { display: !veryNarrow, text: "Sleep Debt (mnt)", color: pal.fjord },
                    ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
                    grid: { drawOnChartArea: false }
                }
            }
        }
    });
}

function buildHealthMonitorSparklineSvg(values, strokeHex) {
    const valid = Array.isArray(values)
        ? values.map(v => Number(v)).filter(v => Number.isFinite(v))
        : [];
    const w = 110, h = 30, pad = 4;
    if (valid.length < 2) {
        return `<svg class="hm-sparkline" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
            <line x1="${pad}" y1="${h / 2}" x2="${w - pad}" y2="${h / 2}" stroke="${escapeHtml(strokeHex)}" stroke-opacity="0.35" stroke-width="1.5" stroke-dasharray="3 3"/>
        </svg>`;
    }
    const minV = Math.min(...valid);
    const maxV = Math.max(...valid);
    const span = maxV - minV;
    const pts = valid.map((v, i) => {
        const x = svgCoord(pad + (i / (valid.length - 1)) * (w - pad * 2));
        const y = span === 0
            ? svgCoord(h / 2)
            : svgCoord(pad + (h - pad * 2) - ((v - minV) / span) * (h - pad * 2));
        return { x, y };
    });
    const last = pts[pts.length - 1];
    const poly = pts.map(p => `${p.x},${p.y}`).join(" ");
    return `<svg class="hm-sparkline" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
        <polyline points="${poly}" fill="none" stroke="${escapeHtml(strokeHex)}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${last.x}" cy="${last.y}" r="2.4" fill="${escapeHtml(strokeHex)}"/>
    </svg>`;
}

function renderHealthMonitorSection(res) {
    const grid = document.getElementById("healthMonitorCardsGrid");
    const statusBadge = document.getElementById("healthMonitorStatusBadge");
    if (!grid || !res || !res.healthMonitor) return;

    const activeCycleHm = (selectedCycleDate && res.healthMonitor.byDate && res.healthMonitor.byDate[selectedCycleDate])
        ? res.healthMonitor.byDate[selectedCycleDate]
        : null;
    const latest = activeCycleHm || res.healthMonitor.latest;
    if (!latest) {
        if (statusBadge) {
            statusBadge.textContent = "Baseline Sedang Dikalibrasi";
            setPillTone(statusBadge, "tone-fjord");
        }
        grid.innerHTML = `<div class="section-subtitle">Menunggu data telemetri harian untuk membangun baseline pribadi.</div>`;
        return;
    }

    if (statusBadge && latest.summary) {
        statusBadge.textContent = latest.summary.statusLabel;
        setPillTone(statusBadge, toneClassFromToken(latest.summary.colorToken));
    }

    grid.innerHTML = (latest.metricsList || []).map(m => {
        const toneCls = toneClassFromToken(m.colorToken);
        const strokeHex = hexFromColorToken(m.colorToken);
        const valText = m.value !== null && m.value !== undefined ? DashboardFormatters.formatNumber(m.value, Number.isInteger(Number(m.value)) ? 0 : 1) : "--";
        const sparkSvg = buildHealthMonitorSparklineSvg(m.recent14, strokeHex);

        const isOneTailedLowBad = m.direction === "one_tailed_low_bad" || m.key === "spo2";
        const normalBandStyle = isOneTailedLowBad
            ? ' style="left: 25%; width: 75%; border-right: none;"'
            : "";

        let bandDotPct = 50;
        let bandText = "Baseline: --";
        let zText = `N=${m.historyCount}/28`;
        if (m.bandLow !== null && m.bandHigh !== null && m.zScore !== null) {
            const zNum = Number(m.zScore);
            const rawDot = isOneTailedLowBad
                ? (zNum >= 0 ? 50 + zNum * 20 : 50 + zNum * 25)
                : (50 + zNum * 25);
            bandDotPct = Math.max(4, Math.min(94, rawDot));
            if (isOneTailedLowBad) {
                bandText = `Batas bawah normal: >= ${DashboardFormatters.formatNumber(m.bandLow, 1)}${m.unit} (one-tailed; nilai lebih tinggi baik)`;
            } else {
                bandText = `Normal: ${DashboardFormatters.formatNumber(m.bandLow, 1)}–${DashboardFormatters.formatNumber(m.bandHigh, 1)} ${m.unit}`;
            }
            zText = `z=${zNum >= 0 ? "+" : ""}${DashboardFormatters.formatNumber(zNum, 2)}`;
        } else if (m.status === "calibrating") {
            bandText = `Kalibrasi (${m.historyCount}/5 hari)`;
        } else {
            bandText = m.statusLabel;
        }

        return `
            <article class="hm-card is-interactive" data-hm-metric="${escapeHtml(m.key)}" data-hm-date="${escapeHtml(latest.calendar_date || "")}" role="button" tabindex="0" aria-label="Buka rincian baseline ${escapeHtml(m.label)}">
                <div class="hm-card-top">
                    <span class="hm-metric-name">${escapeHtml(m.label)}</span>
                    <span class="hm-status-badge ${escapeHtml(toneCls)}">${escapeHtml(m.statusLabel)}</span>
                </div>
                <div class="hm-val-spark-row">
                    <div class="hm-val-group">
                        <strong class="hm-val">${escapeHtml(valText)}</strong>
                        <span class="hm-unit">${escapeHtml(m.unit)}</span>
                    </div>
                    ${sparkSvg}
                </div>
                <div class="hm-baseline-band">
                    <div class="hm-band-track">
                        <div class="hm-band-normal"${normalBandStyle}></div>
                        ${m.zScore !== null ? `<div class="hm-band-dot" style="left: ${bandDotPct.toFixed(1)}%;"></div>` : ""}
                    </div>
                    <div class="hm-band-meta">
                        <span>${escapeHtml(bandText)}</span>
                        <span>${escapeHtml(zText)}</span>
                    </div>
                </div>
                <div class="hm-card-foot">
                    <span class="hm-avail-chip tone-${m.availabilityStatus === "Tersedia" ? "pine" : (m.availabilityStatus === "Parsial" ? "ochre" : "fjord")}">${escapeHtml(m.availabilityStatus || "Tersedia")}</span>
                    <span class="hm-drill-cue">Detail baseline &rarr;</span>
                </div>
            </article>
        `;
    }).join("");
}

function buildStrainRecoveryOfflineSvg(rows, pairs, mode) {
    const pal = getThemePalette();
    if (mode === "quadrant") {
        const pts = Array.isArray(pairs) ? pairs : [];
        if (pts.length === 0) return buildSvgEmptyChart("Kuadran Strain vs Recovery Esok", "Belum ada pasangan hari berurutan");
        const w = 560, h = 210, pad = { top: 24, right: 20, bottom: 28, left: 42 };
        const plotW = w - pad.left - pad.right;
        const plotH = h - pad.top - pad.bottom;

        const grid = [0, 50, 100].map(v => {
            const y = svgCoord(pad.top + plotH - (v / 100) * plotH);
            return `<line x1="${pad.left}" y1="${y}" x2="${pad.left + plotW}" y2="${y}" stroke="${pal.gridColor}" stroke-width="1"/>
                    <text x="${pad.left - 6}" y="${svgCoord(y + 3)}" text-anchor="end" fill="${pal.textMuted}" font-size="9.5" font-family="JetBrains Mono, monospace">${v}%</text>`;
        }).join("");

        const circles = pts.map(p => {
            const strainVal = svgSafeNum(p && p.strain);
            const recVal = svgSafeNum(p && p.nextRecovery);
            if (strainVal === null || recVal === null) return "";
            const cx = svgCoord(pad.left + (Math.min(21, Math.max(0, strainVal)) / 21) * plotW);
            const cy = svgCoord(pad.top + plotH - (Math.min(100, Math.max(0, recVal)) / 100) * plotH);
            const col = recVal >= 67 ? pal.pine : (recVal >= 34 ? pal.ochre : pal.oxblood);
            return `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${col}" fill-opacity="0.88" stroke="${pal.pointBorderColor}" stroke-width="1"/>`;
        }).join("");

        return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Kuadran Strain vs Recovery">
            <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
            <text x="${pad.left}" y="14" fill="${pal.textSecondary}" font-size="10" font-weight="600" font-family="Plus Jakarta Sans, sans-serif">Day Strain(t) [0-21] vs Recovery(t+1) [0-100%]</text>
            ${grid}
            ${circles}
            <text x="${pad.left}" y="${h - 8}" fill="${pal.textMuted}" font-size="9.5" font-family="JetBrains Mono, monospace">0</text>
            <text x="${svgCoord(pad.left + plotW / 2)}" y="${h - 8}" text-anchor="middle" fill="${pal.textMuted}" font-size="9.5" font-family="JetBrains Mono, monospace">10.5</text>
            <text x="${pad.left + plotW}" y="${h - 8}" text-anchor="end" fill="${pal.textMuted}" font-size="9.5" font-family="JetBrains Mono, monospace">21</text>
        </svg>`;
    }

    const safeRows = Array.isArray(rows) ? rows : [];
    if (safeRows.length === 0) return buildSvgEmptyChart("Strain vs Recovery", "Belum ada data Strain & Recovery");
    const w = 560, h = 210, pad = { top: 26, right: 16, bottom: 24, left: 40 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const slot = plotW / Math.max(1, safeRows.length);
    const barW = Math.max(2, Math.min(20, slot * 0.6));
    const labels = safeRows.map(r => formatDateLabel(r && r.calendar_date));

    const axes = buildOfflineSeriesAxes(w, h, pad, 0, 100, labels, [
        { label: "Day Strain (0-21)", color: pal.terracotta },
        { label: "Recovery (%)", color: pal.pine }
    ]);

    const bars = safeRows.map((r, i) => {
        const st = svgSafeNum(r && r.dayStrain);
        if (st === null) return "";
        const normH = svgCoord((Math.min(21, Math.max(0, st)) / 21) * plotH);
        const x = svgCoord(pad.left + i * slot + (slot - barW) / 2);
        const y = svgCoord(pad.top + plotH - normH);
        return `<rect x="${x}" y="${y}" width="${svgCoord(barW)}" height="${normH}" rx="2" fill="${pal.terracottaSoft}"/>`;
    }).join("");

    const recPts = [];
    safeRows.forEach((r, i) => {
        const rv = svgSafeNum(r && r.recoveryScore);
        if (rv === null) return;
        const x = svgCoord(pad.left + i * slot + slot / 2);
        const y = svgCoord(pad.top + plotH - (Math.min(100, Math.max(0, rv)) / 100) * plotH);
        recPts.push(`${x},${y}`);
    });

    return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Tren Strain dan Recovery">
        <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
        ${axes}
        ${bars}
        ${recPts.length >= 2 ? `<polyline points="${recPts.join(" ")}" fill="none" stroke="${pal.pine}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
    </svg>`;
}

function renderStrainRecoverySection(res) {
    if (!res) return;

    const strainChrono = (res.strainAzm && res.strainAzm.chronological) ? res.strainAzm.chronological : [];
    const recByDate = (res.recovery && res.recovery.byDate) ? res.recovery.byDate : {};
    const combinedAll = strainChrono.map(row => {
        const rec = row.calendar_date ? recByDate[row.calendar_date] : null;
        return {
            calendar_date: row.calendar_date,
            dayStrain: row.dayStrain,
            optimalRange: row.optimalRange || GarminAnalyticsEngine.computeOptimalStrainRange(rec ? rec.score : null, row.dayStrain),
            recoveryScore: rec ? rec.score : null
        };
    });
    const activeDate = getActiveCycleDate();
    let endIdx = combinedAll.length - 1;
    if (activeDate) {
        const foundIdx = combinedAll.findIndex(r => r && r.calendar_date === activeDate);
        if (foundIdx >= 0) endIdx = foundIdx;
    }
    const startIdx = currentRange > 0 ? Math.max(0, endIdx - currentRange + 1) : 0;
    const rows = combinedAll.slice(startIdx, endIdx + 1);
    const insights = res.insights || {};

    // ACWR & Pearson r cards
    const acwrValEl = document.getElementById("acwrValue");
    const acwrBadgeEl = document.getElementById("acwrStatusBadge");
    const acwrMetaEl = document.getElementById("acwrMetaText");
    if (acwrValEl) {
        acwrValEl.textContent = insights.acwr !== null && insights.acwr !== undefined
            ? DashboardFormatters.formatNumber(insights.acwr, 2)
            : "--";
    }
    if (acwrBadgeEl) {
        acwrBadgeEl.textContent = insights.acwrLabel || "Kalibrasi Kronis";
        setPillTone(acwrBadgeEl, toneClassFromToken(insights.acwrColorToken));
    }
    if (acwrMetaEl) {
        if (insights.acwr === null || insights.acwr === undefined) {
            acwrMetaEl.textContent = `Riwayat ${insights.dayCount || 0}/14 hari (butuh minimal 14 hari)`;
        } else {
            const chronicLabel = insights.isPartialChronic ? `Kronis Parsial (${insights.dayCount} hari)` : "Kronis 28 hari";
            acwrMetaEl.textContent = `Akut 7 hari: ${DashboardFormatters.formatNumber(insights.acuteMean, 1)} • ${chronicLabel}: ${DashboardFormatters.formatNumber(insights.chronicMean, 1)}`;
        }
    }

    const rValEl = document.getElementById("strainRecoveryPearsonVal");
    const rDescEl = document.getElementById("strainRecoveryPearsonDesc");
    const rNum = Number(insights.pearsonR || 0);
    if (rValEl) rValEl.textContent = `r = ${rNum >= 0 ? "+" : ""}${DashboardFormatters.formatNumber(rNum, 2)}`;
    if (rDescEl) {
        const pairCount = Array.isArray(insights.pairs) ? insights.pairs.length : 0;
        rDescEl.textContent = pairCount >= 3
            ? `Dihitung dari ${pairCount} pasangan hari berurutan`
            : "Menunggu minimal 3 pasangan hari berurutan";
    }

    // Stress Monitor Panel (follows selectedCycleDate if set)
    const activeDayForStress = (activeDate && dashboardData && Array.isArray(dashboardData.daily_history))
        ? dashboardData.daily_history.find(d => d && d.calendar_date === activeDate)
        : null;
    const sm = (activeDayForStress && GarminAnalyticsEngine.computeStressMonitor)
        ? GarminAnalyticsEngine.computeStressMonitor(activeDayForStress, dashboardData.daily_history || [])
        : (res.stressMonitor || null);
    const smDateEl = document.getElementById("stressMonitorDateLabel");
    const smRatioEl = document.getElementById("stressPassiveRatioBadge");
    const smBarEl = document.getElementById("stressMonitorStackedBar");
    const smLegendEl = document.getElementById("stressMonitorLegend");

    if (sm && smDateEl) {
        smDateEl.textContent = sm.calendar_date
            ? `Siklus ${DashboardFormatters.formatDateIndo(sm.calendar_date)} • Activity stress dipisahkan dari stres pasif`
            : "Memisahkan activity stress dari stres fisiologis pasif";
    }

    const pal = getThemePalette();

    if (sm && sm.mode === "segmented" && Array.isArray(sm.segments)) {
        if (smRatioEl) {
            smRatioEl.textContent = `Stres Pasif Tinggi: ${sm.passiveHighRatioPct}% (${sm.categoryLabel})`;
            setPillTone(smRatioEl, toneClassFromToken(sm.colorToken));
        }
        if (smBarEl) {
            smBarEl.innerHTML = sm.segments.map(seg => {
                const segHex = seg.colorToken ? hexFromColorToken(seg.colorToken) : seg.hex;
                return `<div class="stress-seg" style="width: ${Math.max(0, seg.pctTotal)}%; background: ${escapeHtml(segHex)};" title="${escapeHtml(seg.label)}: ${seg.minutes} mnt (${seg.pctTotal}%)"></div>`;
            }).join("");
        }
        if (smLegendEl) {
            smLegendEl.innerHTML = sm.segments.map(seg => {
                const segHex = seg.colorToken ? hexFromColorToken(seg.colorToken) : seg.hex;
                return `
                <div class="stress-legend-item">
                    <span class="stress-legend-dot" style="background: ${escapeHtml(segHex)};"></span>
                    <span>${escapeHtml(seg.label)}: ${seg.minutes}m (${seg.pctTotal}%)</span>
                </div>
            `;
            }).join("");
        }
    } else if (sm) {
        const avgS = sm.avgStress !== null && sm.avgStress !== undefined ? Math.round(sm.avgStress) : null;
        const maxS = sm.maxStress !== null && sm.maxStress !== undefined ? Math.round(sm.maxStress) : null;
        if (smRatioEl) {
            smRatioEl.textContent = avgS !== null ? `Avg ${avgS} • ${sm.categoryLabel}` : "Menunggu Data Stres";
            setPillTone(smRatioEl, toneClassFromToken(sm.colorToken));
        }
        if (smBarEl) {
            const pct = avgS !== null ? Math.max(4, Math.min(100, avgS)) : 0;
            const fillHex = hexFromColorToken(sm.colorToken);
            smBarEl.innerHTML = `<div class="stress-seg" style="width: ${pct}%; background: ${fillHex};" title="Rata-rata Stres: ${avgS ?? "--"}"></div>`;
        }
        if (smLegendEl) {
            smLegendEl.innerHTML = `
                <div class="stress-legend-item"><span class="stress-legend-dot" style="background: ${pal.pine};"></span><span>Rest (&lt;25)</span></div>
                <div class="stress-legend-item"><span class="stress-legend-dot" style="background: ${pal.ochre};"></span><span>Moderat (25–50)</span></div>
                <div class="stress-legend-item"><span class="stress-legend-dot" style="background: ${pal.oxblood};"></span><span>Tinggi (&gt;50)</span></div>
                <div class="stress-legend-item"><span>Avg: ${avgS ?? "--"} • Max: ${maxS ?? "--"}</span></div>
            `;
        }
    }

    // Chart.js or Offline SVG
    const canvas = document.getElementById("strainRecoveryChart");
    if (!canvas) return;
    if (typeof Chart === "undefined") {
        if (strainRecoveryChart) { strainRecoveryChart.destroy(); strainRecoveryChart = null; }
        showChartOfflineFallback(canvas, buildStrainRecoveryOfflineSvg(rows, insights.pairs || [], strainRecoveryMode));
        return;
    }
    hideChartOfflineFallback(canvas);

    const compact = isCompactViewport();
    const veryNarrow = isVeryNarrowViewport();
    const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : canvas;
    if (strainRecoveryChart) strainRecoveryChart.destroy();

    if (strainRecoveryMode === "quadrant") {
        const pairs = Array.isArray(insights.pairs) ? insights.pairs : [];
        const scatterPts = pairs.map(p => ({
            x: Number(p.strain),
            y: Number(p.nextRecovery),
            strainDate: p.strainDate,
            recoveryDate: p.recoveryDate
        }));
        const ptColors = scatterPts.map(p => p.y >= 67 ? pal.pine : (p.y >= 34 ? pal.ochre : pal.oxblood));

        strainRecoveryChart = new Chart(ctx, {
            type: "scatter",
            data: {
                datasets: [{
                    label: "Day Strain(t) vs Next-Day Recovery(t+1)",
                    data: scatterPts,
                    backgroundColor: ptColors,
                    borderColor: pal.pointBorderColor,
                    borderWidth: 1.5,
                    pointRadius: 6,
                    pointHoverRadius: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: "top", labels: { boxWidth: 10, font: { size: compact ? 10 : 11 }, color: pal.textSecondary } },
                    tooltip: {
                        ...pal.tooltip,
                        callbacks: {
                            label: (c) => {
                                const raw = c.raw || {};
                                return `${raw.strainDate || "--"} Strain ${Number(raw.x || 0).toFixed(1)} -> ${raw.recoveryDate || "--"} Recovery ${Math.round(raw.y || 0)}%`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        min: 0,
                        max: 21,
                        title: {
                            display: true,
                            text: veryNarrow ? "Strain (0–21)" : "Day Strain (0–21)",
                            color: pal.textSecondary,
                            ...(compact ? { font: { size: 10 } } : {})
                        },
                        ticks: compact
                            ? { maxTicksLimit: 6, maxRotation: 0, font: { size: 10 }, color: pal.textSecondary }
                            : { color: pal.textSecondary },
                        grid: { color: pal.gridColor }
                    },
                    y: {
                        min: 0,
                        max: 100,
                        title: { display: !veryNarrow, text: "Next-Day Recovery (%)", color: pal.textSecondary },
                        ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
                        grid: { color: pal.gridColor }
                    }
                }
            }
        });
        return;
    }

    const labels = rows.map(r => formatDateLabel(r.calendar_date));
    const strainData = rows.map(r => r.dayStrain);
    const recoveryData = rows.map(r => r.recoveryScore);
    const optMinData = rows.map(r => r.optimalRange ? r.optimalRange.min : null);
    const optMaxData = rows.map(r => r.optimalRange ? r.optimalRange.max : null);

    strainRecoveryChart = new Chart(ctx, {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Day Strain (0–21)",
                    data: strainData,
                    backgroundColor: pal.terracottaSoft,
                    hoverBackgroundColor: pal.terracotta,
                    borderRadius: 4,
                    yAxisID: "y",
                    order: 3
                },
                {
                    label: "Optimal Max",
                    data: optMaxData,
                    type: "line",
                    borderColor: pal.pineMid,
                    borderDash: [4, 4],
                    borderWidth: 1.5,
                    pointRadius: 0,
                    fill: false,
                    yAxisID: "y",
                    order: 2
                },
                {
                    label: "Optimal Min",
                    data: optMinData,
                    type: "line",
                    borderColor: pal.pineMid,
                    backgroundColor: pal.pineFill,
                    borderDash: [4, 4],
                    borderWidth: 1.5,
                    pointRadius: 0,
                    fill: "-1",
                    yAxisID: "y",
                    order: 2
                },
                {
                    label: "Recovery (%)",
                    data: recoveryData,
                    type: "line",
                    borderColor: pal.pine,
                    backgroundColor: pal.pine,
                    borderWidth: 2.4,
                    tension: 0.3,
                    pointRadius: 3,
                    spanGaps: true,
                    yAxisID: "y1",
                    order: 1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            plugins: {
                legend: { position: "top", labels: { boxWidth: compact ? 10 : 11, font: { size: compact ? 10 : 11 }, color: pal.textSecondary } },
                tooltip: { ...pal.tooltip }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: compact
                        ? { maxTicksLimit: 6, maxRotation: 0, autoSkip: true, font: { size: 10 }, color: pal.textSecondary }
                        : { color: pal.textSecondary }
                },
                y: {
                    min: 0,
                    max: 21,
                    position: "left",
                    title: { display: !veryNarrow, text: "Day Strain (0–21)", color: pal.terracotta },
                    ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
                    grid: { color: pal.gridColor }
                },
                y1: {
                    min: 0,
                    max: 100,
                    position: "right",
                    title: { display: !veryNarrow, text: "Recovery (%)", color: pal.pine },
                    ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
                    grid: { drawOnChartArea: false }
                }
            }
        }
    });
}

function isJournalFormActiveOrDirty() {
    if (journalFormDirty) return true;
    if (typeof document === "undefined") return false;
    const form = document.getElementById("journalCheckinForm");
    const active = document.activeElement;
    if (form && active && typeof form.contains === "function" && form.contains(active)) {
        return true;
    }
    return false;
}

function syncJournalFormControlsFromEntry(dateStr, entry) {
    const dateInput = document.getElementById("journalDateInput");
    const customInput = document.getElementById("journalCustomTagInput");
    const noteInput = document.getElementById("journalNoteInput");
    const counterEl = document.getElementById("journalNoteCounter");
    const modeBadge = document.getElementById("journalFormModeBadge");

    if (dateInput && dateStr) dateInput.value = dateStr;

    selectedJournalEnergy = (entry && entry.energy_rating != null) ? Number(entry.energy_rating) : null;
    selectedJournalTags = new Set(entry && Array.isArray(entry.tags) ? entry.tags : []);

    const energyBtns = document.querySelectorAll("#journalEnergyPills .energy-pill[data-energy]");
    energyBtns.forEach(btn => {
        const val = Number(btn.dataset ? btn.dataset.energy : 0);
        const isActive = selectedJournalEnergy === val;
        if (btn.classList) btn.classList.toggle("is-selected", isActive);
        if (typeof btn.setAttribute === "function") btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    });

    const tagBtns = document.querySelectorAll("#journalPresetTagsGrid .journal-tag-chip[data-tag]");
    tagBtns.forEach(btn => {
        const tagId = btn.dataset ? btn.dataset.tag : "";
        const isActive = Boolean(tagId && selectedJournalTags.has(tagId));
        if (btn.classList) btn.classList.toggle("is-selected", isActive);
        if (typeof btn.setAttribute === "function") btn.setAttribute("aria-pressed", isActive ? "true" : "false");
    });

    if (customInput) {
        customInput.value = (entry && Array.isArray(entry.custom_tags)) ? entry.custom_tags.join(", ") : "";
    }
    if (noteInput) {
        noteInput.value = (entry && typeof entry.note === "string") ? entry.note : "";
    }
    if (counterEl) {
        const len = noteInput && noteInput.value ? noteInput.value.length : 0;
        counterEl.textContent = `${len} / 500`;
    }
    if (modeBadge) {
        modeBadge.textContent = entry ? "Mengedit Entri Tersimpan" : "Entri Baru";
        setPillTone(modeBadge, entry ? "tone-pine" : "tone-fjord");
    }
}

function renderDailyJournalSection(res) {
    if (typeof GarminAnalyticsEngine === "undefined") return;
    const store = GarminAnalyticsEngine.readJournalStore();
    const entriesMap = store && store.entries ? store.entries : {};

    // Hydrate form ONLY if user is not currently typing or dirty (auto-polling protection)
    if (!isJournalFormActiveOrDirty()) {
        const dateInput = document.getElementById("journalDateInput");
        const defaultDate = getActiveCycleDate()
            || (res && res.latestDate)
            || (dashboardData && dashboardData.daily_history && dashboardData.daily_history[0] && dashboardData.daily_history[0].calendar_date)
            || formatLocalDateYMD(new Date());
        if (dateInput) {
            const todayMax = formatLocalDateYMD(new Date());
            if (typeof dateInput.setAttribute === "function") {
                dateInput.setAttribute("max", todayMax > defaultDate ? todayMax : defaultDate);
            }
        }
        const activeDate = (dateInput && dateInput.value && GarminAnalyticsEngine.isValidDateKey(dateInput.value))
            ? dateInput.value
            : defaultDate;
        syncJournalFormControlsFromEntry(activeDate, entriesMap[activeDate] || null);
    }

    // Recent 7 Entries
    const recentEl = document.getElementById("journalRecentList");
    if (recentEl) {
        const sortedDates = Object.keys(entriesMap).sort((a, b) => b.localeCompare(a)).slice(0, 7);
        if (sortedDates.length === 0) {
            recentEl.innerHTML = `<div class="section-subtitle">Belum ada entri jurnal tersimpan. Mulai check-in hari ini di form atas.</div>`;
        } else {
            const presetLabelMap = Object.create(null);
            GarminAnalyticsEngine.JOURNAL_PRESET_TAGS.forEach(t => { presetLabelMap[t.id] = t.label; });

            recentEl.innerHTML = sortedDates.map(dt => {
                const e = entriesMap[dt] || {};
                const energyPill = e.energy_rating != null
                    ? `<span class="journal-entry-pill is-energy">Energi ${escapeHtml(e.energy_rating)}/5</span>`
                    : "";
                const tagPills = [
                    ...(Array.isArray(e.tags) ? e.tags.map(t => (Object.prototype.hasOwnProperty.call(presetLabelMap, t) ? presetLabelMap[t] : t)) : []),
                    ...(Array.isArray(e.custom_tags) ? e.custom_tags : [])
                ].map(lbl => `<span class="journal-entry-pill">${escapeHtml(lbl)}</span>`).join("");
                const noteHtml = e.note ? `<p class="journal-entry-note">${escapeHtml(e.note)}</p>` : "";

                return `
                    <article class="journal-entry-item">
                        <div class="journal-entry-top">
                            <span class="journal-entry-date">${escapeHtml(formatDateIndo(dt) || dt)}</span>
                            <div class="journal-entry-actions">
                                <button type="button" class="journal-mini-btn" data-journal-edit="${escapeHtml(dt)}">Edit</button>
                                <button type="button" class="journal-mini-btn is-danger" data-journal-delete="${escapeHtml(dt)}">Hapus</button>
                            </div>
                        </div>
                        <div class="journal-entry-tags">${energyPill}${tagPills}</div>
                        ${noteHtml}
                    </article>
                `;
            }).join("");
        }
    }

    // Habit Impact Panel
    const recoveryByDate = (res && res.recovery && res.recovery.byDate) ? res.recovery.byDate : {};
    const dailyHistory = (dashboardData && Array.isArray(dashboardData.daily_history)) ? dashboardData.daily_history : [];
    const impactRes = GarminAnalyticsEngine.computeJournalHabitImpacts(dailyHistory, recoveryByDate, store);

    const summaryEl = document.getElementById("journalImpactSummary");
    const listEl = document.getElementById("journalImpactBarsList");
    const isSleepMode = journalImpactMetric === "sleep";

    if (summaryEl) {
        const eligCnt = isSleepMode
            ? (impactRes.impacts || []).filter(x => x.eligibleSleep).length
            : impactRes.eligibleCount;
        summaryEl.textContent = `${impactRes.journaledDatesCount} hari berjurnal • ${eligCnt} kebiasaan lolos gate N ≥ 5`;
    }

    if (listEl) {
        const items = impactRes.impacts || [];
        if (items.length === 0) {
            listEl.innerHTML = `<div class="section-subtitle">Belum ada tag kebiasaan yang tercatat di jurnal.</div>`;
        } else {
            listEl.innerHTML = items.map(item => {
                const eligible = isSleepMode ? item.eligibleSleep : item.eligible;
                const deltaVal = isSleepMode ? item.deltaSleep : item.deltaRecovery;
                const nW = isSleepMode ? item.nWithSleep : item.nWith;
                const nWO = isSleepMode ? item.nWithoutSleep : item.nWithout;
                const unitSuffix = isSleepMode ? " pt" : "%";

                if (eligible && deltaVal !== null) {
                    const isPos = deltaVal >= 0;
                    const magPct = Math.min(100, Math.round((Math.abs(deltaVal) / 25) * 100));
                    const deltaStr = `${deltaVal >= 0 ? "+" : ""}${deltaVal.toFixed(1)}${unitSuffix}`;
                    return `
                        <div class="impact-row">
                            <div class="impact-row-header">
                                <span class="impact-tag-name">${escapeHtml(item.label)}</span>
                                <span class="impact-delta-badge ${isPos ? "tone-pine" : "tone-oxblood"}">${escapeHtml(deltaStr)}</span>
                            </div>
                            <div class="impact-diverging-track" aria-label="${escapeHtml(item.label)} ${escapeHtml(deltaStr)}">
                                <div class="impact-half-left">${!isPos ? `<div class="impact-fill-neg" style="width: ${magPct}%;"></div>` : ""}</div>
                                <div class="impact-center-axis"></div>
                                <div class="impact-half-right">${isPos ? `<div class="impact-fill-pos" style="width: ${magPct}%;"></div>` : ""}</div>
                            </div>
                            <div class="impact-meta-line">WITH: ${nW} hari • WITHOUT: ${nWO} hari berjurnal</div>
                        </div>
                    `;
                }

                const progressPct = Math.min(100, Math.round(((Math.min(5, nW) + Math.min(5, nWO)) / 10) * 100));
                return `
                    <div class="impact-row">
                        <div class="impact-row-header">
                            <span class="impact-tag-name">${escapeHtml(item.label)}</span>
                            <span class="impact-delta-badge tone-fjord">Gate N ≥ 5</span>
                        </div>
                        <div class="impact-gate-track">
                            <div class="impact-gate-fill" style="width: ${progressPct}%;"></div>
                        </div>
                        <div class="impact-meta-line">WITH: ${nW}/5 • WITHOUT: ${nWO}/5 hari berjurnal</div>
                    </div>
                `;
            }).join("");
        }
    }
}

function renderPerformanceAzmPill(res) {
    const pill = document.getElementById("perfWeeklyAzmPill");
    if (!pill || !res || !res.strainAzm || !res.strainAzm.weeklyAzm) return;
    const azm = res.strainAzm.weeklyAzm;
    pill.textContent = `AZM Minggu Ini: ${azm.currentWeekAzm} / ${azm.target} • 7 Hari Terakhir: ${azm.rolling7Azm} AZM`;
}

function setupFivePillarControls() {
    // 1. Quick Journal CTA from Tab 1 Command Deck -> Tab 2 Journal Form
    const quickBtn = document.getElementById("quickJournalBtn");
    if (quickBtn) {
        quickBtn.addEventListener("click", () => {
            switchToTab("tab-insights");
            const journalSec = document.getElementById("dailyJournalSection") || document.getElementById("journalCheckinForm");
            if (journalSec && typeof journalSec.scrollIntoView === "function") {
                const isExplicitReduced = typeof document !== "undefined" && document.documentElement &&
                    typeof document.documentElement.getAttribute === "function" &&
                    document.documentElement.getAttribute("data-reduced-motion") === "true";
                journalSec.scrollIntoView({ behavior: isExplicitReduced ? "auto" : "smooth", block: "start" });
            }
            const noteInput = document.getElementById("journalNoteInput");
            if (noteInput && typeof noteInput.focus === "function") {
                try {
                    noteInput.focus({ preventScroll: true });
                } catch (e) { /* ignore */ }
            }
        });
    }

    // 2. Strain vs Recovery mode toggle
    const srToggle = document.getElementById("strainRecoveryModeToggle");
    if (srToggle && typeof srToggle.querySelectorAll === "function") {
        const pills = srToggle.querySelectorAll(".toggle-pill");
        pills.forEach(pill => {
            pill.addEventListener("click", () => {
                pills.forEach(p => p.classList && p.classList.remove("active"));
                if (pill.classList) pill.classList.add("active");
                strainRecoveryMode = (pill.dataset && pill.dataset.srMode) || "trend";
                if (latestAnalyticsResult) {
                    renderStrainRecoverySection(latestAnalyticsResult);
                }
            });
        });
    }

    // 3. Journal Impact Metric toggle (Recovery vs Sleep Score)
    const impactToggle = document.getElementById("journalImpactMetricToggle");
    if (impactToggle && typeof impactToggle.querySelectorAll === "function") {
        const pills = impactToggle.querySelectorAll(".toggle-pill");
        pills.forEach(pill => {
            pill.addEventListener("click", () => {
                pills.forEach(p => p.classList && p.classList.remove("active"));
                if (pill.classList) pill.classList.add("active");
                journalImpactMetric = (pill.dataset && pill.dataset.impactMetric) || "recovery";
                renderDailyJournalSection(latestAnalyticsResult);
            });
        });
    }

    // 4. Daily Journal Form Controls
    const form = document.getElementById("journalCheckinForm");
    const dateInput = document.getElementById("journalDateInput");
    const customInput = document.getElementById("journalCustomTagInput");
    const noteInput = document.getElementById("journalNoteInput");
    const counterEl = document.getElementById("journalNoteCounter");

    if (dateInput) {
        dateInput.addEventListener("change", () => {
            journalFormDirty = false;
            const store = GarminAnalyticsEngine.readJournalStore();
            const dt = dateInput.value;
            syncJournalFormControlsFromEntry(dt, (store.entries && store.entries[dt]) || null);
        });
    }

    const energyWrap = document.getElementById("journalEnergyPills");
    if (energyWrap) {
        energyWrap.addEventListener("click", (e) => {
            const btn = e && e.target && typeof e.target.closest === "function"
                ? e.target.closest(".energy-pill[data-energy]")
                : null;
            if (!btn) return;
            const val = Number(btn.dataset ? btn.dataset.energy : 0);
            selectedJournalEnergy = (selectedJournalEnergy === val) ? null : val;
            journalFormDirty = true;
            const allBtns = energyWrap.querySelectorAll(".energy-pill[data-energy]");
            allBtns.forEach(b => {
                const active = Number(b.dataset ? b.dataset.energy : 0) === selectedJournalEnergy;
                if (b.classList) b.classList.toggle("is-selected", active);
                if (typeof b.setAttribute === "function") b.setAttribute("aria-pressed", active ? "true" : "false");
            });
        });
    }

    const tagsWrap = document.getElementById("journalPresetTagsGrid");
    if (tagsWrap) {
        tagsWrap.addEventListener("click", (e) => {
            const chip = e && e.target && typeof e.target.closest === "function"
                ? e.target.closest(".journal-tag-chip[data-tag]")
                : null;
            if (!chip || !chip.dataset || !chip.dataset.tag) return;
            const tagId = chip.dataset.tag;
            if (selectedJournalTags.has(tagId)) {
                selectedJournalTags.delete(tagId);
            } else {
                selectedJournalTags.add(tagId);
            }
            journalFormDirty = true;
            const active = selectedJournalTags.has(tagId);
            if (chip.classList) chip.classList.toggle("is-selected", active);
            if (typeof chip.setAttribute === "function") chip.setAttribute("aria-pressed", active ? "true" : "false");
        });
    }

    if (customInput) {
        customInput.addEventListener("input", () => {
            journalFormDirty = true;
        });
    }

    if (noteInput) {
        noteInput.addEventListener("input", () => {
            journalFormDirty = true;
            if (counterEl) {
                counterEl.textContent = `${(noteInput.value || "").length} / 500`;
            }
        });
    }

    if (form) {
        form.addEventListener("submit", (e) => {
            if (e && typeof e.preventDefault === "function") e.preventDefault();
            const dt = (dateInput && dateInput.value)
                || (latestAnalyticsResult && latestAnalyticsResult.latestDate)
                || formatLocalDateYMD(new Date());
            const customTags = customInput && customInput.value
                ? customInput.value.split(",").map(s => s.trim()).filter(Boolean)
                : [];
            const noteVal = noteInput ? (noteInput.value || "") : "";

            const res = GarminAnalyticsEngine.upsertJournalEntry(dt, {
                tags: Array.from(selectedJournalTags),
                custom_tags: customTags,
                energy_rating: selectedJournalEnergy,
                note: noteVal
            });
            if (!res.ok) {
                showDashboardToast(res.error || "Gagal menyimpan entri jurnal.");
                return;
            }
            journalFormDirty = false;
            if (dashboardData) {
                latestAnalyticsResult = GarminAnalyticsEngine.analyzeAll(dashboardData, res.store, {
                    rangeDays: currentRange,
                    recoveryMode: selectedRecoveryModel
                });
            }
            syncJournalFormControlsFromEntry(dt, res.entry);
            renderDailyJournalSection(latestAnalyticsResult);
            showDashboardToast(`Jurnal ${formatDateIndo(dt) || dt} berhasil disimpan.`);
        });
    }

    // 5. Recent Entries Edit & Delete Delegation
    const recentList = document.getElementById("journalRecentList");
    if (recentList) {
        recentList.addEventListener("click", (e) => {
            const editBtn = e && e.target && typeof e.target.closest === "function"
                ? e.target.closest("[data-journal-edit]")
                : null;
            if (editBtn && editBtn.dataset && editBtn.dataset.journalEdit) {
                const dt = editBtn.dataset.journalEdit;
                const store = GarminAnalyticsEngine.readJournalStore();
                journalFormDirty = false;
                syncJournalFormControlsFromEntry(dt, (store.entries && store.entries[dt]) || null);
                if (noteInput && typeof noteInput.focus === "function") noteInput.focus();
                return;
            }
            const delBtn = e && e.target && typeof e.target.closest === "function"
                ? e.target.closest("[data-journal-delete]")
                : null;
            if (delBtn && delBtn.dataset && delBtn.dataset.journalDelete) {
                const dt = delBtn.dataset.journalDelete;
                const nextStore = GarminAnalyticsEngine.deleteJournalEntry(dt);
                journalFormDirty = false;
                if (dashboardData) {
                    latestAnalyticsResult = GarminAnalyticsEngine.analyzeAll(dashboardData, nextStore, {
                        rangeDays: currentRange,
                        recoveryMode: selectedRecoveryModel
                    });
                }
                const currentDt = dateInput ? dateInput.value : dt;
                syncJournalFormControlsFromEntry(currentDt, (nextStore.entries && nextStore.entries[currentDt]) || null);
                renderDailyJournalSection(latestAnalyticsResult);
                showDashboardToast(`Entri jurnal ${formatDateIndo(dt) || dt} dihapus.`);
            }
        });
    }

    // 6. Export & Import Journal JSON
    const exportJournalBtn = document.getElementById("exportJournalBtn");
    if (exportJournalBtn) {
        exportJournalBtn.addEventListener("click", () => {
            const payload = GarminAnalyticsEngine.exportJournalPayload();
            const dateTag = formatLocalDateYMD(new Date());
            try {
                if (
                    typeof Blob !== "undefined" &&
                    typeof URL !== "undefined" &&
                    typeof URL.createObjectURL === "function" &&
                    document.body &&
                    typeof document.body.appendChild === "function"
                ) {
                    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
                    const objUrl = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = objUrl;
                    a.download = `garmin-daily-journal-${dateTag}.json`;
                    if (a.style) a.style.display = "none";
                    document.body.appendChild(a);
                    if (typeof a.click === "function") a.click();
                    if (typeof a.remove === "function") a.remove();
                    if (typeof URL.revokeObjectURL === "function" && typeof setTimeout === "function") {
                        setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
                    }
                }
                showDashboardToast(`Jurnal (${Object.keys(payload.entries || {}).length} entri) berhasil diekspor.`);
            } catch (err) {
                showDashboardToast("Gagal mengekspor jurnal JSON.");
            }
        });
    }

    const importJournalBtn = document.getElementById("importJournalBtn");
    const importFileInput = document.getElementById("importJournalFileInput");
    if (importJournalBtn && importFileInput) {
        importJournalBtn.addEventListener("click", () => {
            if (typeof importFileInput.click === "function") {
                importFileInput.click();
            }
        });
        importFileInput.addEventListener("change", () => {
            const file = importFileInput.files && importFileInput.files[0];
            if (!file || typeof FileReader === "undefined") return;
            const reader = new FileReader();
            reader.onload = () => {
                const res = GarminAnalyticsEngine.importJournalPayload(String(reader.result || ""), { mode: "merge" });
                importFileInput.value = "";
                if (!res.ok) {
                    showDashboardToast(res.error || "File JSON jurnal tidak valid.");
                    return;
                }
                journalFormDirty = false;
                if (dashboardData) {
                    latestAnalyticsResult = GarminAnalyticsEngine.analyzeAll(dashboardData, res.store, {
                        rangeDays: currentRange,
                        recoveryMode: selectedRecoveryModel
                    });
                }
                const currentDt = dateInput ? dateInput.value : "";
                if (currentDt && res.store && res.store.entries) {
                    syncJournalFormControlsFromEntry(currentDt, res.store.entries[currentDt] || null);
                }
                renderDailyJournalSection(latestAnalyticsResult);
                showDashboardToast(`Berhasil mengimpor ${res.importedCount} entri jurnal (total ${res.totalCount}).`);
            };
            reader.readAsText(file, "utf-8");
        });
    }
}

function syncOverflowMobileControls() {
    if (typeof document === "undefined") return;
    const menu = document.getElementById("headerOverflowMenu");
    if (!menu || typeof menu.querySelector !== "function") return;

    const syncSource = document.getElementById("syncStatusText");
    const mobileSync = menu.querySelector("[data-mobile-sync-status]");
    if (mobileSync && syncSource) {
        mobileSync.textContent = syncSource.textContent || "Disinkronkan (Google Drive)";
    }

    const deviceEl = document.getElementById("deviceBadge");
    const fageEl = document.getElementById("headerFitnessAge");
    const mobileDeviceMeta = menu.querySelector("[data-mobile-device-meta]");
    if (mobileDeviceMeta) {
        const parts = [];
        if (deviceEl && deviceEl.textContent) parts.push(deviceEl.textContent.trim());
        if (fageEl && fageEl.textContent) parts.push(fageEl.textContent.trim());
        if (parts.length > 0) {
            mobileDeviceMeta.textContent = parts.join(" • ");
        }
    }

    const mobileThemeLabel = menu.querySelector("[data-mobile-theme-label]");
    if (mobileThemeLabel) {
        const isDark = typeof isWhoopDarkTheme === "function"
            ? isWhoopDarkTheme()
            : safeLSGet("whoop_theme", "sandstone") === "whoop-dark";
        mobileThemeLabel.textContent = isDark ? "Ganti Tema: Sandstone Light" : "Ganti Tema: WHOOP Dark";
    }
}

function setupOverflowMenu() {
    if (typeof document === "undefined") return;
    const btn = document.getElementById("headerOverflowBtn");
    const menu = document.getElementById("headerOverflowMenu");
    if (!btn || !menu) return;
    if (menu.dataset && menu.dataset.overflowBound === "true") {
        syncOverflowMobileControls();
        return;
    }
    if (menu.dataset) menu.dataset.overflowBound = "true";

    const closeMenu = (restoreFocus = false) => {
        menu.hidden = true;
        if (typeof btn.setAttribute === "function") {
            btn.setAttribute("aria-expanded", "false");
        }
        if (restoreFocus && typeof btn.focus === "function") {
            btn.focus();
        }
    };

    syncOverflowMobileControls();

    btn.addEventListener("click", (e) => {
        if (e && typeof e.stopPropagation === "function") e.stopPropagation();
        const willOpen = Boolean(menu.hidden);
        if (willOpen) {
            syncOverflowMobileControls();
        }
        menu.hidden = !willOpen;
        if (typeof btn.setAttribute === "function") {
            btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
        }
    });

    const handleOutsideClose = (e) => {
        if (menu.hidden) return;
        const target = e && e.target;
        if (target && ((typeof menu.contains === "function" && menu.contains(target)) || (typeof btn.contains === "function" && btn.contains(target)))) {
            return;
        }
        closeMenu(false);
    };

    if (typeof document.addEventListener === "function") {
        document.addEventListener("click", handleOutsideClose);
        document.addEventListener("pointerdown", handleOutsideClose);
        document.addEventListener("keydown", (e) => {
            if (e && e.key === "Escape" && !menu.hidden) {
                closeMenu(true);
            }
        });
    }

    const exportBtn = document.getElementById("exportSnapshotBtn");
    if (exportBtn) {
        exportBtn.addEventListener("click", () => closeMenu(false));
    }

    const mobileRefreshBtn = typeof menu.querySelector === "function"
        ? menu.querySelector('[data-mobile-action="refresh"]')
        : null;
    if (mobileRefreshBtn) {
        mobileRefreshBtn.addEventListener("click", () => {
            closeMenu(false);
            const refreshBtn = document.getElementById("refreshBtn");
            if (refreshBtn && typeof refreshBtn.click === "function") {
                refreshBtn.click();
            }
        });
    }

    const mobileThemeBtn = typeof menu.querySelector === "function"
        ? menu.querySelector('[data-mobile-action="theme"]')
        : null;
    if (mobileThemeBtn) {
        mobileThemeBtn.addEventListener("click", () => {
            const themeBtn = document.getElementById("themeToggleBtn");
            if (themeBtn && typeof themeBtn.click === "function") {
                themeBtn.click();
            }
            syncOverflowMobileControls();
            closeMenu(false);
        });
    }
}

function attachModalAccessibility(modal, closeBtn, onCloseCallback = null) {
    if (!modal || modal._a11yBound) return;
    modal._a11yBound = true;
    modal._prevFocus = null;

    const closeModal = (restoreFocus = true) => {
        modal.classList.remove("is-open", "active");
        modal.setAttribute("aria-hidden", "true");
        if (typeof document !== "undefined" && document.body) {
            document.body.classList.remove("modal-open");
        }
        const prev = modal._prevFocus;
        modal._prevFocus = null;
        if (restoreFocus && prev && prev.isConnected && typeof prev.focus === "function") {
            prev.focus();
        }
        if (typeof onCloseCallback === "function") {
            onCloseCallback();
        }
    };

    modal._openModalA11y = () => {
        modal._prevFocus = (typeof document !== "undefined") ? document.activeElement : null;
        modal.classList.add("is-open", "active");
        modal.setAttribute("aria-hidden", "false");
        if (typeof document !== "undefined" && document.body) {
            document.body.classList.add("modal-open");
        }
        if (closeBtn && typeof closeBtn.focus === "function") {
            setTimeout(() => closeBtn.focus(), 40);
        }
    };
    modal._closeModalA11y = closeModal;

    if (closeBtn) {
        closeBtn.addEventListener("click", () => closeModal(true));
    }
    modal.addEventListener("click", (e) => {
        if (e && e.target === modal) closeModal(true);
    });
    modal.addEventListener("keydown", (e) => {
        if (!modal.classList.contains("is-open")) return;
        if (e.key === "Escape") {
            e.preventDefault();
            closeModal(true);
            return;
        }
        if (e.key === "Tab") {
            const rawFocusables = modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
            const focusables = Array.from(rawFocusables || []).filter(el => !el.disabled && el.offsetParent !== null);
            if (focusables.length === 0) return;
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            const active = document.activeElement;
            if (!modal.contains(active)) {
                e.preventDefault();
                (e.shiftKey ? last : first).focus();
            } else if (e.shiftKey && active === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && active === last) {
                e.preventDefault();
                first.focus();
            }
        }
    });
}

function setupRecoveryMethodModal() {
    const openBtn = document.getElementById("recoveryMethodInfoBtn");
    const modal = document.getElementById("recoveryMethodModal");
    const closeBtn = document.getElementById("recoveryMethodCloseBtn");
    if (!modal) return;

    attachModalAccessibility(modal, closeBtn);
    if (openBtn) {
        openBtn.addEventListener("click", (e) => {
            if (e && typeof e.stopPropagation === "function") e.stopPropagation();
            if (typeof modal._openModalA11y === "function") modal._openModalA11y();
        });
    }
}

function renderActivityGoalEvaluation(activity, goalKey = null) {
    const selectEl = document.getElementById("modalGoalSelect");
    const bodyEl = document.getElementById("modalGoalEvalBody");
    if (!bodyEl || !activity || typeof GarminAnalyticsEngine === "undefined" || !GarminAnalyticsEngine.evaluateActivityAgainstGoal) return;

    const hrZones = dashboardData ? dashboardData.hr_zones_profile : null;
    const evalRes = GarminAnalyticsEngine.evaluateActivityAgainstGoal(activity, goalKey, hrZones);

    if (selectEl) {
        const optsHtml = evalRes.availableGoals.map(g =>
            `<option value="${escapeHtml(g.key)}"${g.key === evalRes.selectedGoal ? " selected" : ""}>${escapeHtml(g.label)}</option>`
        ).join("");
        if (selectEl.innerHTML !== optsHtml) selectEl.innerHTML = optsHtml;
        selectEl.value = evalRes.selectedGoal;

        if (!selectEl.dataset.goalBound) {
            selectEl.dataset.goalBound = "true";
            selectEl.addEventListener("change", () => {
                if (!dashboardData || !Array.isArray(dashboardData.activities) || currentModalActivityId === null) return;
                const activeAct = dashboardData.activities.find(x => String(x.activity_id) === String(currentModalActivityId));
                if (activeAct) {
                    renderActivityGoalEvaluation(activeAct, selectEl.value);
                }
            });
        }
    }

    const toneCls = toneClassFromToken(evalRes.statusTone);
    const durLong = evalRes.durationSec > 0 ? DashboardFormatters.formatDuration(evalRes.durationSec, "long") : "-";
    const strainStr = DashboardFormatters.formatNumber(evalRes.sessionStrain, 1);

    if (evalRes.isStrength) {
        const hrStr = evalRes.avgHr ? `${Math.round(evalRes.avgHr)} bpm` : "-";
        const maxHrStr = evalRes.maxHr ? `${Math.round(evalRes.maxHr)} bpm` : "-";
        bodyEl.innerHTML = `
            <div class="modal-goal-summary-row">
                <span class="modal-goal-pill ${escapeHtml(toneCls)}">${escapeHtml(evalRes.statusLabel)}</span>
                <span class="modal-goal-meta">Durasi ${escapeHtml(durLong)} &bull; Avg/Max HR ${escapeHtml(hrStr)} / ${escapeHtml(maxHrStr)} &bull; Strain ${escapeHtml(strainStr)}</span>
            </div>
            <div class="modal-goal-strength-note">${escapeHtml(evalRes.loadNote)}</div>
            <div class="modal-goal-tip-box">
                <strong>Saran Sesi Berikutnya:</strong>
                <p>${escapeHtml(evalRes.nextSessionTip)}</p>
            </div>
        `;
        return;
    }

    const zoneRowsHtml = evalRes.zones.map(z => {
        const isOut = evalRes.outTargetZones.includes(z.zone);
        const durZ = z.seconds !== null ? DashboardFormatters.formatDuration(z.seconds, "compact") : (evalRes.estimatedAvgZone === z.zone ? "Est." : "0m");
        return `
            <div class="modal-goal-z-row${isOut && z.pct > 0 ? " is-out-target" : ""}">
                <span class="modal-goal-z-lbl"><i class="hr-z-dot z${z.zone}"></i>Z${z.zone}</span>
                <div class="modal-goal-z-track"><div class="modal-goal-z-fill z${z.zone}" style="width: ${z.pct}%;"></div></div>
                <span class="modal-goal-z-val">${z.pct}% (${escapeHtml(durZ)})</span>
            </div>
        `;
    }).join("");

    bodyEl.innerHTML = `
        <div class="modal-goal-summary-row">
            <span class="modal-goal-pill ${escapeHtml(toneCls)}">${escapeHtml(evalRes.statusLabel)}</span>
            <span class="modal-goal-meta">Sesuai target (${escapeHtml(evalRes.selectedGoalLabel)}): <strong>${evalRes.inTargetPct}%</strong> &bull; Strain ${escapeHtml(strainStr)}</span>
        </div>
        <div class="modal-goal-out-alert${evalRes.outTargetPct > 0 ? " has-out" : ""}">
            ${escapeHtml(evalRes.outTargetSummary)}
        </div>
        <div class="modal-goal-z-grid">${zoneRowsHtml}</div>
        <div class="modal-goal-tip-box">
            <strong>Saran Sesi Berikutnya:</strong>
            <p>${escapeHtml(evalRes.nextSessionTip)}</p>
        </div>
    `;
}

function setupRecoveryFlowModal() {
    const card = document.getElementById("cmdRecoveryCard");
    const modal = document.getElementById("recoveryFlowModal");
    const closeBtn = document.getElementById("recoveryFlowCloseBtn");
    const jumpStrainBtn = document.getElementById("flowJumpToStrain");
    const jumpSleepBtn = document.getElementById("flowJumpToSleep");
    if (!modal) return;

    attachModalAccessibility(modal, closeBtn);

    if (card && !card._flowBound) {
        card._flowBound = true;
        card.addEventListener("click", (e) => {
            if (e && e.target && typeof e.target.closest === "function") {
                if (e.target.closest('button, a, [role="group"], input, select')) return;
            }
            openRecoveryFlowModal(getActiveCycleDate());
        });
        card.addEventListener("keydown", (e) => {
            if (e && (e.key === "Enter" || e.key === " ")) {
                if (e.target && typeof e.target.closest === "function" && e.target.closest('button, a, [role="group"], input, select')) return;
                e.preventDefault();
                openRecoveryFlowModal(getActiveCycleDate());
            }
        });
    }

    const scrollAndFocus = (targetId) => {
        if (typeof modal._closeModalA11y === "function") {
            modal._closeModalA11y(false);
        }
        const target = document.getElementById(targetId);
        if (!target) return;
        const isReduced = typeof document !== "undefined" && document.documentElement &&
            document.documentElement.getAttribute && document.documentElement.getAttribute("data-reduced-motion") === "true";
        if (typeof target.scrollIntoView === "function") {
            target.scrollIntoView({ behavior: isReduced ? "auto" : "smooth", block: "center" });
        }
        setTimeout(() => {
            if (typeof target.focus === "function") {
                target.focus({ preventScroll: true });
            }
        }, isReduced ? 20 : 250);
    };

    if (jumpStrainBtn) {
        jumpStrainBtn.addEventListener("click", () => scrollAndFocus("cmdStrainCard"));
    }
    if (jumpSleepBtn) {
        jumpSleepBtn.addEventListener("click", () => scrollAndFocus("whoopSleepPlanner"));
    }
}

function openRecoveryFlowModal(dateStr = null) {
    const modal = document.getElementById("recoveryFlowModal");
    if (!modal || !dashboardData || typeof GarminAnalyticsEngine === "undefined") return;

    const res = latestAnalyticsResult || GarminAnalyticsEngine.analyzeAll(dashboardData, null, {
        rangeDays: currentRange,
        recoveryMode: selectedRecoveryModel
    });
    const activeDate = dateStr || getActiveCycleDate() || res.latestDate;
    const rec = (activeDate && res.recovery && res.recovery.byDate && res.recovery.byDate[activeDate])
        ? res.recovery.byDate[activeDate]
        : (res.recovery ? res.recovery.latest : null);
    const strainObj = (activeDate && res.strainAzm && res.strainAzm.byDate && res.strainAzm.byDate[activeDate])
        ? res.strainAzm.byDate[activeDate]
        : (res.strainAzm ? res.strainAzm.latest : null);
    const sleepObj = (activeDate && res.sleepCoaching && res.sleepCoaching.byDate && res.sleepCoaching.byDate[activeDate])
        ? res.sleepCoaching.byDate[activeDate]
        : (res.sleepCoaching ? res.sleepCoaching.latest : null);
    const hmDay = (activeDate && res.healthMonitor && res.healthMonitor.byDate && res.healthMonitor.byDate[activeDate])
        ? res.healthMonitor.byDate[activeDate]
        : (res.healthMonitor ? res.healthMonitor.latest : null);
    const dayMetrics = GarminAnalyticsEngine.getMetricsForDate
        ? GarminAnalyticsEngine.getMetricsForDate(activeDate, dashboardData, res)
        : null;

    const isWhoopPure = selectedRecoveryModel !== "hybrid";
    const cycleBadgeEl = document.getElementById("flowCycleBadge");
    if (cycleBadgeEl) {
        cycleBadgeEl.textContent = `${DashboardFormatters.formatDateIndo(activeDate)} • ${isWhoopPure ? "WHOOP Biometric" : "Hybrid Garmin"}`;
    }

    const scoreVal = rec && rec.score !== null && rec.score !== undefined ? Math.round(Number(rec.score)) : null;
    const tone = getScoreTone(scoreVal);
    const dayStrain = strainObj && strainObj.dayStrain !== null && strainObj.dayStrain !== undefined ? Number(strainObj.dayStrain) : 0;
    const optRange = (scoreVal !== null && strainObj && strainObj.optimalRange)
        ? strainObj.optimalRange
        : (scoreVal !== null ? GarminAnalyticsEngine.computeOptimalStrainRange(scoreVal, dayStrain) : null);
    const tonightMin = (sleepObj && sleepObj.sleepNeededTonightMin !== undefined && sleepObj.sleepNeededTonightMin !== null)
        ? sleepObj.sleepNeededTonightMin
        : ((res.sleepCoaching && res.sleepCoaching.tonightNeededMin) ? res.sleepCoaching.tonightNeededMin : 450);

    const heroStrip = document.getElementById("flowHeroStrip");
    if (heroStrip) {
        const recValStr = scoreVal !== null ? `${scoreVal}%` : "-";
        const targetStrainStr = optRange
            ? `${DashboardFormatters.formatNumber(optRange.min, 1)}–${DashboardFormatters.formatNumber(optRange.max, 1)}`
            : "Belum Tersedia";
        const sleepNeedStr = formatMinutesHM(tonightMin);
        heroStrip.innerHTML = `
            <div class="flow-hero-step">
                <span class="flow-step-lbl">1. Recovery Pagi</span>
                <strong class="flow-step-val ${escapeHtml(tone.cssClass)}">${escapeHtml(recValStr)}</strong>
                <span class="flow-step-sub">${escapeHtml(scoreVal !== null ? tone.label : "Data Tidak Lengkap")}</span>
            </div>
            <div class="flow-hero-arrow" aria-hidden="true">&rarr;</div>
            <div class="flow-hero-step">
                <span class="flow-step-lbl">2. Target Strain</span>
                <strong class="flow-step-val">${escapeHtml(targetStrainStr)}</strong>
                <span class="flow-step-sub">Tercapai ${escapeHtml(DashboardFormatters.formatNumber(dayStrain, 1))} / 21</span>
            </div>
            <div class="flow-hero-arrow" aria-hidden="true">&rarr;</div>
            <div class="flow-hero-step">
                <span class="flow-step-lbl">3. Kebutuhan Tidur</span>
                <strong class="flow-step-val">${escapeHtml(sleepNeedStr)}</strong>
                <span class="flow-step-sub">Malam ini (termasuk beban hari ini)</span>
            </div>
        `;
    }

    const comps = rec && rec.components ? rec.components : {};
    const hmMetrics = hmDay && hmDay.metrics ? hmDay.metrics : {};
    const driversGrid = document.getElementById("flowDriversGrid");
    if (driversGrid) {
        const drivers = [
            {
                name: "HRV Overnight",
                weight: isWhoopPure ? "45%" : "30%",
                avail: Boolean(comps.hrv && comps.hrv.available),
                valStr: (comps.hrv && comps.hrv.available) ? `${DashboardFormatters.formatNumber(Math.round(comps.hrv.value), 0)} ms` : "-",
                baseStr: (comps.hrv && comps.hrv.baselineMean !== null && comps.hrv.baselineMean !== undefined)
                    ? `Baseline 28 hari: ${DashboardFormatters.formatNumber(comps.hrv.baselineMean, 1)} ms`
                    : (hmMetrics.hrv && hmMetrics.hrv.baselineMean !== null ? `Baseline 28 hari: ${DashboardFormatters.formatNumber(hmMetrics.hrv.baselineMean, 1)} ms` : "Baseline belum cukup"),
                score: (comps.hrv && comps.hrv.available) ? comps.hrv.score : null,
                missingReason: "Data HRV malam tidak tersedia pada tanggal ini"
            },
            {
                name: "RHR (Resting HR)",
                weight: isWhoopPure ? "30%" : "25%",
                avail: Boolean(comps.rhr && comps.rhr.available),
                valStr: (comps.rhr && comps.rhr.available) ? `${DashboardFormatters.formatNumber(Math.round(comps.rhr.value), 0)} bpm` : "-",
                baseStr: (comps.rhr && comps.rhr.baselineMean !== null && comps.rhr.baselineMean !== undefined)
                    ? `Baseline 28 hari: ${DashboardFormatters.formatNumber(comps.rhr.baselineMean, 1)} bpm`
                    : (hmMetrics.rhr && hmMetrics.rhr.baselineMean !== null ? `Baseline 28 hari: ${DashboardFormatters.formatNumber(hmMetrics.rhr.baselineMean, 1)} bpm` : "Baseline belum cukup"),
                score: (comps.rhr && comps.rhr.available) ? comps.rhr.score : null,
                missingReason: "Data Resting HR tidak tersedia pada tanggal ini"
            },
            {
                name: "Kualitas & Durasi Tidur",
                weight: isWhoopPure ? "20%" : "25%",
                avail: Boolean(comps.sleep && comps.sleep.available),
                valStr: (comps.sleep && comps.sleep.available)
                    ? `Skor ${Math.round(comps.sleep.value)}${comps.sleep.sleepPerfPct !== null && comps.sleep.sleepPerfPct !== undefined ? ` (${Math.round(comps.sleep.sleepPerfPct)}% keb.)` : ""}`
                    : "-",
                baseStr: (dayMetrics && dayMetrics.actualSleepSec)
                    ? `Tidur aktual: ${DashboardFormatters.formatDuration(dayMetrics.actualSleepSec, "compact")} (target 7j 30m)`
                    : "Target dasar: 7j 30m",
                score: (comps.sleep && comps.sleep.available) ? comps.sleep.score : null,
                missingReason: "Skor/durasi tidur malam tidak tersedia"
            },
            {
                name: "Body Battery Bangun",
                weight: isWhoopPure ? "0% (Mode WHOOP)" : "15%",
                avail: Boolean(comps.bb && comps.bb.available),
                valStr: (comps.bb && comps.bb.available) ? `${Math.round(comps.bb.value)}/100` : "-",
                baseStr: isWhoopPure ? "Aktif jika beralih ke mode Hybrid Garmin" : "Energi saat bangun pagi (bb_wake)",
                score: (comps.bb && comps.bb.available) ? comps.bb.score : null,
                missingReason: "bb_wake tidak tercatat pada tanggal ini"
            },
            {
                name: "Stres Fisiologis",
                weight: "5%",
                avail: Boolean(comps.stress && comps.stress.available),
                valStr: (comps.stress && comps.stress.available) ? `${Math.round(comps.stress.value)} pt` : "-",
                baseStr: (hmMetrics.sleep_stress && hmMetrics.sleep_stress.baselineMean !== null)
                    ? `Baseline 28 hari: ${DashboardFormatters.formatNumber(hmMetrics.sleep_stress.baselineMean, 1)} pt`
                    : "Skala 0–100 (lebih rendah lebih baik)",
                score: (comps.stress && comps.stress.available) ? comps.stress.score : null,
                missingReason: "Data stres tidak tersedia pada tanggal ini"
            }
        ];

        driversGrid.innerHTML = drivers.map(d => {
            const drvTone = getScoreTone(d.score);
            const scoreBadge = d.score !== null ? `Skor ${d.score}/100` : "Kosong";
            return `
                <article class="flow-driver-card">
                    <div class="flow-driver-top">
                        <span class="flow-driver-name">${escapeHtml(d.name)}</span>
                        <span class="flow-driver-weight">Bobot ${escapeHtml(d.weight)}</span>
                    </div>
                    <div class="flow-driver-mid">
                        <strong class="flow-driver-val">${escapeHtml(d.valStr)}</strong>
                        <span class="flow-driver-score ${escapeHtml(drvTone.cssClass)}">${escapeHtml(scoreBadge)}</span>
                    </div>
                    <div class="flow-driver-sub">${escapeHtml(d.avail ? d.baseStr : d.missingReason)}</div>
                </article>
            `;
        }).join("");
    }

    const impactBody = document.getElementById("flowSessionImpactBody");
    if (impactBody) {
        const allActs = Array.isArray(dashboardData.activities) ? dashboardData.activities : [];
        const dayActs = allActs.filter(a => {
            const dt = a && (a.calendar_date || (a.start_time_local ? String(a.start_time_local).slice(0, 10) : null));
            return dt === activeDate;
        });

        const hrZones = dashboardData ? dashboardData.hr_zones_profile : null;
        const strainDeltaText = optRange
            ? (dayStrain < optRange.min
                ? `Tersisa ${DashboardFormatters.formatNumber(optRange.min - dayStrain, 1)} menuju batas bawah optimal (${DashboardFormatters.formatNumber(optRange.min, 1)}–${DashboardFormatters.formatNumber(optRange.max, 1)}).`
                : (dayStrain <= optRange.max
                    ? `Berada dalam rentang target optimal (${DashboardFormatters.formatNumber(optRange.min, 1)}–${DashboardFormatters.formatNumber(optRange.max, 1)}).`
                    : `Surplus +${DashboardFormatters.formatNumber(dayStrain - optRange.max, 1)} di atas batas atas optimal (${DashboardFormatters.formatNumber(optRange.max, 1)}).`))
            : "Rentang target optimal belum tersedia karena skor Recovery tidak lengkap.";

        const extraStrainMin = (sleepObj && sleepObj.strainExtraMin !== undefined && sleepObj.strainExtraMin !== null)
            ? Math.round(Number(sleepObj.strainExtraMin))
            : Math.round(Math.min(45, Math.max(0, (dayStrain - 10) * 4.5)));
        const debtMin = sleepObj && sleepObj.sleepDebtMin ? Math.round(Number(sleepObj.sleepDebtMin)) : 0;
        const debtRepayMin = (sleepObj && sleepObj.debtRepaymentMin !== undefined && sleepObj.debtRepaymentMin !== null)
            ? Math.round(Number(sleepObj.debtRepaymentMin))
            : Math.round(debtMin * 0.35);
        const coach = GarminAnalyticsEngine.computeStrainWorkoutCoach
            ? GarminAnalyticsEngine.computeStrainWorkoutCoach(dayStrain, optRange, strainObj ? strainObj.rawLoad : null, rec)
            : null;

        let sessionsHtml = "";
        if (dayActs.length > 0) {
            sessionsHtml = `<div class="flow-session-list">${dayActs.map(a => {
                const st = GarminAnalyticsEngine.computeActivityStrainSummary
                    ? GarminAnalyticsEngine.computeActivityStrainSummary(a, null, hrZones)
                    : { sessionStrain: 0, colorToken: "--accent-fjord" };
                const stTone = toneClassFromToken(st.colorToken);
                const durS = a.duration_sec ? DashboardFormatters.formatDuration(a.duration_sec, "long") : "-";
                const hrS = a.avg_hr ? `Avg HR ${Math.round(a.avg_hr)} bpm` : "";
                return `
                    <div class="flow-session-item">
                        <div>
                            <strong class="flow-session-name">${escapeHtml(a.activity_name || a.activity_type || "Latihan")}</strong>
                            <div class="flow-session-meta">${escapeHtml(durS)}${hrS ? " • " + escapeHtml(hrS) : ""}</div>
                        </div>
                        <span class="act-strain-badge ${escapeHtml(stTone)}">${escapeHtml(DashboardFormatters.formatNumber(st.sessionStrain, 1))} Strain</span>
                    </div>
                `;
            }).join("")}</div>`;
        } else {
            sessionsHtml = `<p class="flow-no-session-note">Belum ada sesi latihan terstruktur pada ${escapeHtml(DashboardFormatters.formatDateIndo(activeDate))}; nilai Strain mencerminkan beban pasif harian.</p>`;
        }

        impactBody.innerHTML = `
            <div class="flow-impact-summary">
                <div class="flow-impact-row">
                    <span>Progres Day Strain:</span>
                    <strong>${escapeHtml(DashboardFormatters.formatNumber(dayStrain, 1))} / 21</strong>
                </div>
                <p class="flow-impact-desc">${escapeHtml(strainDeltaText)}</p>
                ${sessionsHtml}
                <div class="flow-sleep-update-box">
                    <strong>Dampak ke Kebutuhan Tidur Malam Ini:</strong>
                    <p>Beban Strain hari ini menambah <strong>+${extraStrainMin} menit</strong> ke kebutuhan tidur malam ini${debtMin > 0 ? ` (ditambah pelunasan sleep debt +${debtRepayMin} menit)` : ""}, sehingga total target menjadi <strong>${escapeHtml(formatMinutesHM(tonightMin))}</strong>.${coach ? " " + escapeHtml(coach.guidance) : ""}</p>
                </div>
            </div>
        `;
    }

    if (typeof modal._openModalA11y === "function") {
        modal._openModalA11y();
    }
}

function setupReadinessBaselineModal() {
    const grid = document.getElementById("healthMonitorCardsGrid");
    const modal = document.getElementById("readinessBaselineModal");
    const closeBtn = document.getElementById("readinessBaselineCloseBtn");
    if (!modal) return;

    attachModalAccessibility(modal, closeBtn);

    if (grid && !grid._hmBound) {
        grid._hmBound = true;
        grid.addEventListener("click", (e) => {
            const card = e && e.target && typeof e.target.closest === "function"
                ? e.target.closest(".hm-card[data-hm-metric]")
                : null;
            if (card) {
                openReadinessBaselineModal(card.getAttribute("data-hm-metric"), card.getAttribute("data-hm-date") || getActiveCycleDate());
            }
        });
        grid.addEventListener("keydown", (e) => {
            if (e && (e.key === "Enter" || e.key === " ")) {
                const card = e.target && typeof e.target.closest === "function"
                    ? e.target.closest(".hm-card[data-hm-metric]")
                    : null;
                if (card) {
                    e.preventDefault();
                    openReadinessBaselineModal(card.getAttribute("data-hm-metric"), card.getAttribute("data-hm-date") || getActiveCycleDate());
                }
            }
        });
    }
}

function openReadinessBaselineModal(metricKey, dateStr = null) {
    const modal = document.getElementById("readinessBaselineModal");
    if (!modal || !dashboardData || typeof GarminAnalyticsEngine === "undefined") return;

    const res = latestAnalyticsResult || GarminAnalyticsEngine.analyzeAll(dashboardData, null, {
        rangeDays: currentRange,
        recoveryMode: selectedRecoveryModel
    });
    const activeDate = dateStr || getActiveCycleDate() || res.latestDate;
    const hmRow = (activeDate && res.healthMonitor && res.healthMonitor.byDate && res.healthMonitor.byDate[activeDate])
        ? res.healthMonitor.byDate[activeDate]
        : (res.healthMonitor ? res.healthMonitor.latest : null);
    if (!hmRow || !hmRow.metrics || !hmRow.metrics[metricKey]) return;

    const m = hmRow.metrics[metricKey];
    const badgeEl = document.getElementById("readinessMetricBadge");
    const titleEl = document.getElementById("readinessBaselineModalTitle");
    const subEl = document.getElementById("readinessBaselineSubtitle");
    const gridEl = document.getElementById("readiness4ElemGrid");
    const provEl = document.getElementById("readinessProvenanceBox");

    if (badgeEl) badgeEl.textContent = `${m.label} • ${DashboardFormatters.formatDateIndo(activeDate)}`;
    if (titleEl) titleEl.textContent = `Rincian Baseline: ${m.label}`;
    if (subEl) subEl.textContent = `Evaluasi kesiapan 4 elemen terhadap rolling baseline 28 hari`;

    const hasVal = m.value !== null && m.value !== undefined;
    const valWithUnit = hasVal
        ? `${DashboardFormatters.formatNumber(m.value, Number.isInteger(Number(m.value)) ? 0 : 1)}${m.unit === "%" ? "%" : " " + m.unit}`
        : "-";

    const isOneTailedLowBad = m.direction === "one_tailed_low_bad" || m.key === "spo2";
    let baselinePosText = m.statusLabel;
    let normalRangeStr = "--";
    if (m.bandLow !== null && m.bandHigh !== null && m.zScore !== null) {
        const zStr = `${Number(m.zScore) >= 0 ? "+" : ""}${DashboardFormatters.formatNumber(m.zScore, 2)}`;
        normalRangeStr = isOneTailedLowBad
            ? `Batas bawah >= ${DashboardFormatters.formatNumber(m.bandLow, 1)}% (one-tailed; lebih tinggi baik)`
            : `${DashboardFormatters.formatNumber(m.bandLow, 1)}–${DashboardFormatters.formatNumber(m.bandHigh, 1)} ${m.unit}`;
        baselinePosText = `${m.statusLabel} (z = ${zStr}, rata-rata ${DashboardFormatters.formatNumber(m.baselineMean, 1)} ${m.unit})`;
    } else if (m.status === "calibrating") {
        baselinePosText = `Kalibrasi baseline (${m.historyCount}/5 hari minimal)`;
    }

    const availStatus = m.availabilityStatus || (hasVal ? "Tersedia" : "Data Kosong");
    const availTone = availStatus === "Tersedia" ? "tone-pine" : (availStatus === "Parsial" ? "tone-ochre" : "tone-oxblood");
    const availExplain = availStatus === "Tersedia"
        ? `Sumber primer tersedia dengan ${m.historyCount} hari pembanding valid.`
        : (availStatus === "Parsial"
            ? (m.provenance && m.provenance.isFallback
                ? "Sumber primer tidur tidak tersedia; menggunakan fallback harian."
                : `Data baseline baru terkumpul ${m.historyCount}/5 hari minimal.`)
            : "Sensor maupun nilai fallback tidak tercatat pada tanggal ini.");

    if (gridEl) {
        gridEl.innerHTML = `
            <article class="readiness-elem-card">
                <span class="readiness-elem-lbl">1. Nilai Aktual</span>
                <strong class="readiness-elem-val">${escapeHtml(valWithUnit)}</strong>
                <span class="readiness-elem-sub">Tanggal siklus: ${escapeHtml(DashboardFormatters.formatDateIndo(activeDate))}</span>
            </article>
            <article class="readiness-elem-card">
                <span class="readiness-elem-lbl">2. Periode Pembanding</span>
                <strong class="readiness-elem-val is-compact">${escapeHtml(m.baselineRangeLabel || "28 hari terakhir")}</strong>
                <span class="readiness-elem-sub">Sampel valid: ${m.historyCount} dari 28 hari sebelumnya</span>
            </article>
            <article class="readiness-elem-card">
                <span class="readiness-elem-lbl">3. Posisi vs Baseline Pribadi</span>
                <strong class="readiness-elem-val is-compact ${escapeHtml(toneClassFromToken(m.colorToken))}">${escapeHtml(baselinePosText)}</strong>
                <span class="readiness-elem-sub">Rentang normal: ${escapeHtml(normalRangeStr)}</span>
            </article>
            <article class="readiness-elem-card">
                <span class="readiness-elem-lbl">4. Status Ketersediaan Data</span>
                <div class="readiness-avail-row">
                    <span class="hm-avail-chip ${escapeHtml(availTone)}">${escapeHtml(availStatus)}</span>
                </div>
                <span class="readiness-elem-sub">${escapeHtml(availExplain)}</span>
            </article>
        `;
    }

    if (provEl) {
        const provLabel = (m.provenance && m.provenance.sourceLabel) ? m.provenance.sourceLabel : "Sumber telemetri Garmin";
        const isFallback = Boolean(m.provenance && m.provenance.isFallback);
        provEl.className = `readiness-provenance-box${isFallback ? " is-fallback" : ""}`;
        provEl.innerHTML = `
            <strong>Asal Data &amp; Transparansi Sensor:</strong>
            <p>${escapeHtml(provLabel)}</p>
        `;
    }

    if (typeof modal._openModalA11y === "function") {
        modal._openModalA11y();
    }
}

function openDrawerForTarget(targetEl) {
    if (!targetEl) return false;
    let opened = false;
    const drawersToOpen = [];
    const tagName = targetEl.tagName ? String(targetEl.tagName).toLowerCase() : "";
    if (tagName === "details" && targetEl.classList && targetEl.classList.contains("hub-drawer")) {
        drawersToOpen.push(targetEl);
    }
    if (typeof targetEl.closest === "function") {
        const parentDrawer = targetEl.closest("details.hub-drawer");
        if (parentDrawer && !drawersToOpen.includes(parentDrawer)) {
            drawersToOpen.push(parentDrawer);
        }
    }
    drawersToOpen.forEach(drawer => {
        if (!drawer.open) {
            drawer.open = true;
            if (typeof drawer.setAttribute === "function") {
                drawer.setAttribute("open", "");
            }
            opened = true;
        }
        if (drawer.dataset) {
            drawer.dataset.userToggled = "true";
        }
    });
    if (opened) {
        resizeChartsSafely([
            stepsChart,
            bodyBatteryChart,
            sleepChart,
            rhrChart,
            recoveryCorrelationChart,
            sleepArchitectureChart,
            sleepDebtChart,
            strainRecoveryChart,
            trainingLoadScatterChart
        ]);
    }
    return opened;
}

function navigateToJumpTarget(hashStr) {
    if (typeof document === "undefined" || !hashStr || typeof hashStr !== "string") return false;
    const cleanId = hashStr.startsWith("#") ? hashStr.slice(1) : hashStr;
    if (!cleanId) return false;
    const targetEl = document.getElementById(cleanId);
    if (!targetEl) return false;

    openDrawerForTarget(targetEl);

    const isReduced = document.documentElement &&
        typeof document.documentElement.getAttribute === "function" &&
        document.documentElement.getAttribute("data-reduced-motion") === "true";

    if (typeof targetEl.scrollIntoView === "function") {
        targetEl.scrollIntoView({ behavior: isReduced ? "auto" : "smooth", block: "start" });
    }
    try {
        if (typeof history !== "undefined" && typeof history.replaceState === "function") {
            history.replaceState(null, "", `#${cleanId}`);
        }
    } catch (e) {}
    return true;
}

function setupJumpLinks() {
    if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return;
    const links = document.querySelectorAll('.tab-jump-links a.jump-link-pill[href^="#"]');
    if (links && typeof links.forEach === "function") {
        links.forEach(link => {
            if (link.dataset && link.dataset.jumpBound === "true") return;
            if (link.dataset) link.dataset.jumpBound = "true";
            link.addEventListener("click", (e) => {
                const href = typeof link.getAttribute === "function" ? link.getAttribute("href") : "";
                if (!href || !href.startsWith("#")) return;
                const targetId = href.slice(1);
                if (!document.getElementById(targetId)) return;
                if (e && typeof e.preventDefault === "function") e.preventDefault();
                navigateToJumpTarget(href);
            });
        });
    }

    if (typeof window !== "undefined") {
        if (window.location && window.location.hash) {
            const initId = window.location.hash.slice(1);
            const initEl = initId ? document.getElementById(initId) : null;
            if (initEl) {
                openDrawerForTarget(initEl);
            }
        }
        if (!window._jumpHashBound && typeof window.addEventListener === "function") {
            window._jumpHashBound = true;
            window.addEventListener("hashchange", () => {
                if (window.location && window.location.hash) {
                    navigateToJumpTarget(window.location.hash);
                }
            });
        }
    }
}

function setupCollapsibleDrawers() {
    if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return;
    const drawers = document.querySelectorAll('details.hub-drawer[data-drawer="responsive"]');
    if (!drawers || drawers.length === 0) return;

    const getIsMobile = () => (
        typeof window !== "undefined" && typeof window.innerWidth === "number" && window.innerWidth < 1024
    );

    const syncResponsiveDrawers = (forceAll = false) => {
        const isMobile = getIsMobile();
        drawers.forEach(d => {
            if (!forceAll && d.dataset && d.dataset.userToggled === "true") return;
            if (isMobile) {
                d.open = false;
                if (typeof d.removeAttribute === "function") d.removeAttribute("open");
            } else {
                d.open = true;
                if (typeof d.setAttribute === "function") d.setAttribute("open", "");
            }
        });
    };

    syncResponsiveDrawers(true);

    drawers.forEach(d => {
        if (d.dataset && d.dataset.drawerBound === "true") return;
        if (d.dataset) d.dataset.drawerBound = "true";

        const summary = typeof d.querySelector === "function" ? d.querySelector("summary") : null;
        if (summary && typeof summary.addEventListener === "function") {
            summary.addEventListener("click", () => {
                if (d.dataset) d.dataset.userToggled = "true";
            });
            summary.addEventListener("keydown", (e) => {
                if (e && (e.key === "Enter" || e.key === " ")) {
                    if (d.dataset) d.dataset.userToggled = "true";
                }
            });
        }

        d.addEventListener("toggle", () => {
            if (d.open) {
                resizeChartsSafely([
                    stepsChart,
                    bodyBatteryChart,
                    sleepChart,
                    rhrChart,
                    recoveryCorrelationChart,
                    sleepArchitectureChart,
                    sleepDebtChart,
                    strainRecoveryChart,
                    trainingLoadScatterChart
                ]);
            }
        });
    });

    if (typeof window !== "undefined" && typeof window.addEventListener === "function" && !window._drawerResizeBound) {
        window._drawerResizeBound = true;
        let lastMobile = getIsMobile();
        window.addEventListener("resize", () => {
            const nextMobile = getIsMobile();
            if (nextMobile !== lastMobile) {
                lastMobile = nextMobile;
                syncResponsiveDrawers(false);
                resizeChartsSafely([
                    stepsChart,
                    bodyBatteryChart,
                    sleepChart,
                    rhrChart,
                    recoveryCorrelationChart,
                    sleepArchitectureChart,
                    sleepDebtChart,
                    strainRecoveryChart,
                    trainingLoadScatterChart
                ]);
            }
        });
    }
}

function setupCoachTopJournalBtn() {
    const btn = document.getElementById("coachTopJournalBtn");
    if (!btn) return;
    btn.addEventListener("click", () => {
        const journalSec = document.getElementById("dailyJournalSection") || document.getElementById("journalCheckinForm");
        if (journalSec && typeof journalSec.scrollIntoView === "function") {
            const isExplicitReduced = typeof document !== "undefined" && document.documentElement &&
                typeof document.documentElement.getAttribute === "function" &&
                document.documentElement.getAttribute("data-reduced-motion") === "true";
            journalSec.scrollIntoView({ behavior: isExplicitReduced ? "auto" : "smooth", block: "start" });
        }
        const noteInput = document.getElementById("journalNoteInput");
        if (noteInput && typeof noteInput.focus === "function") {
            try {
                noteInput.focus({ preventScroll: true });
            } catch (e) { /* ignore */ }
        }
    });
}

// =============================================================================
// FITBIT & WHOOP 5-PILLAR PURE ANALYTICS ENGINE + DAILY JOURNAL STORAGE
// Self-contained, DOM-independent, timezone-invariant, zero-emoji pure module.
// =============================================================================

const GarminAnalyticsEngine = (() => {
    const JOURNAL_STORAGE_KEY = "garmin_daily_journal_v1";
    const DEFAULT_HR_ZONES = Object.freeze({
        z2Floor: 118,
        z3Floor: 137,
        z4Floor: 157,
        z5Floor: 176,
        maxHeartRateUsed: 196
    });
    const STRAIN_ZONE_WEIGHTS = Object.freeze([0.5, 1.2, 2.4, 4.2, 6.5]);

    const JOURNAL_PRESET_TAGS = Object.freeze([
        { id: "late_caffeine", label: "Kafein Sore (>14:00)", icon: "coffee" },
        { id: "late_workout", label: "Olahraga Malam", icon: "activity" },
        { id: "alcohol", label: "Alkohol", icon: "droplet" },
        { id: "magnesium", label: "Suplemen/Magnesium", icon: "pill" },
        { id: "high_work_stress", label: "Stres Kerja Tinggi", icon: "briefcase" },
        { id: "good_hydration", label: "Hidrasi Cukup", icon: "glass" },
        { id: "illness_fatigue", label: "Gejala Sakit/Lelah", icon: "thermometer" },
        { id: "late_meal", label: "Makan Malam Larut", icon: "utensils" }
    ]);

    const HEALTH_MONITOR_SPECS = Object.freeze([
        { key: "rhr", label: "Resting HR", unit: "bpm", sigmaFloor: 1.5, direction: "high_bad" },
        { key: "hrv", label: "HRV Overnight", unit: "ms", sigmaFloor: 3.5, direction: "low_bad" },
        { key: "spo2", label: "SpO2 Tidur", unit: "%", sigmaFloor: 0.8, direction: "one_tailed_low_bad" },
        { key: "respiration", label: "Laju Pernapasan", unit: "brpm", sigmaFloor: 0.7, direction: "two_sided" },
        { key: "sleep_stress", label: "Sleep Stress", unit: "pt", sigmaFloor: 3.0, direction: "high_bad" }
    ]);

    function clamp(x, lo, hi) {
        const n = Number(x);
        if (!Number.isFinite(n)) return lo;
        return Math.min(hi, Math.max(lo, n));
    }

    function firstFinite(...vals) {
        for (let i = 0; i < vals.length; i++) {
            const v = vals[i];
            if (v !== null && v !== undefined && v !== "" && typeof v !== "boolean") {
                const n = Number(v);
                if (Number.isFinite(n)) return n;
            }
        }
        return null;
    }

    function round1(x) {
        const n = Number(x);
        if (!Number.isFinite(n)) return null;
        return Math.round(n * 10) / 10;
    }

    function round2(x) {
        const n = Number(x);
        if (!Number.isFinite(n)) return null;
        return Math.round(n * 100) / 100;
    }

    function mean(arr) {
        if (!Array.isArray(arr) || arr.length === 0) return null;
        let sum = 0;
        let count = 0;
        for (let i = 0; i < arr.length; i++) {
            const n = Number(arr[i]);
            if (Number.isFinite(n)) {
                sum += n;
                count++;
            }
        }
        return count > 0 ? sum / count : null;
    }

    function safeStd(arr, sigmaFloor = 0) {
        if (!Array.isArray(arr) || arr.length === 0) return sigmaFloor;
        const nums = [];
        for (let i = 0; i < arr.length; i++) {
            const n = Number(arr[i]);
            if (Number.isFinite(n)) nums.push(n);
        }
        if (nums.length === 0) return sigmaFloor;
        const m = mean(nums);
        let sq = 0;
        for (let i = 0; i < nums.length; i++) {
            const d = nums[i] - m;
            sq += d * d;
        }
        const std = Math.sqrt(sq / nums.length);
        return Math.max(std, sigmaFloor);
    }

    function parseYMDToUTCMs(dateStr) {
        if (!dateStr || typeof dateStr !== "string") return null;
        const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return null;
        const y = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10) - 1;
        const d = parseInt(m[3], 10);
        const ms = Date.UTC(y, mo, d);
        return Number.isFinite(ms) ? ms : null;
    }

    function diffCalendarDays(dateStrA, dateStrB) {
        const msA = parseYMDToUTCMs(dateStrA);
        const msB = parseYMDToUTCMs(dateStrB);
        if (msA === null || msB === null) return null;
        return Math.round((msB - msA) / 86400000);
    }

    function getActivityDate(act) {
        if (!act || typeof act !== "object") return null;
        if (act.calendar_date && typeof act.calendar_date === "string") {
            return act.calendar_date.slice(0, 10);
        }
        if (act.start_time_local && typeof act.start_time_local === "string") {
            return act.start_time_local.slice(0, 10);
        }
        return null;
    }

    function groupActivitiesByDate(activities) {
        const map = new Map();
        if (!Array.isArray(activities)) return map;
        for (let i = 0; i < activities.length; i++) {
            const act = activities[i];
            const dt = getActivityDate(act);
            if (!dt) continue;
            if (!map.has(dt)) map.set(dt, []);
            map.get(dt).push(act);
        }
        return map;
    }

    function sortChronological(dailyHistory) {
        if (!Array.isArray(dailyHistory)) return [];
        const items = dailyHistory.filter(d => d && typeof d === "object");
        if (items.length <= 1) return [...items];

        const hasDates = items.every(d => typeof d.calendar_date === "string" && d.calendar_date.length >= 10);
        if (hasDates) {
            return [...items].sort((a, b) => a.calendar_date.localeCompare(b.calendar_date));
        }
        return [...items].reverse();
    }

    function hasAnyTelemetry(day) {
        if (!day || typeof day !== "object") return false;
        const fields = [
            day.total_steps, day.resting_hr, day.body_battery_max, day.body_battery_latest,
            day.bb_wake, day.sleep_score, day.sleeping_seconds, day.total_sleep_sec,
            day.avg_stress, day.avg_sleep_stress, day.hrv_overnight, day.avg_spo2,
            day.sleep_spo2, day.avg_respiration, day.sleep_respiration
        ];
        return fields.some(v => firstFinite(v) !== null);
    }

    function findEffectiveLatestIndex(chronological) {
        if (!Array.isArray(chronological) || chronological.length === 0) return -1;
        for (let i = chronological.length - 1; i >= 0; i--) {
            if (hasAnyTelemetry(chronological[i])) return i;
        }
        return chronological.length - 1;
    }

    function getRollingWindowValues(chronological, idx, extractorFn, windowDays = 28) {
        const vals = [];
        const curDate = chronological[idx] ? chronological[idx].calendar_date : null;
        const curMs = parseYMDToUTCMs(curDate);

        for (let j = idx - 1; j >= 0; j--) {
            const prevDay = chronological[j];
            if (!prevDay) continue;
            if (curMs !== null) {
                const prevMs = parseYMDToUTCMs(prevDay.calendar_date);
                if (prevMs !== null) {
                    const diff = Math.round((curMs - prevMs) / 86400000);
                    if (diff < 1) continue;
                    if (diff > windowDays) break;
                }
            } else if (idx - j > windowDays) {
                break;
            }
            const val = extractorFn(prevDay);
            if (val !== null && Number.isFinite(val)) {
                vals.push(val);
            }
        }
        return vals;
    }

    function getCircularMinutes(localMs, gmtMs) {
        const localNum = firstFinite(localMs);
        if (localNum !== null && localNum > 0) {
            const d = new Date(localNum);
            if (Number.isFinite(d.getTime())) {
                return d.getUTCHours() * 60 + d.getUTCMinutes();
            }
        }
        const gmtNum = firstFinite(gmtMs);
        if (gmtNum !== null && gmtNum > 0) {
            const d = new Date(gmtNum + 7 * 3600000);
            if (Number.isFinite(d.getTime())) {
                return d.getUTCHours() * 60 + d.getUTCMinutes();
            }
        }
        return null;
    }

    function circularMeanMin(mins) {
        if (!Array.isArray(mins) || mins.length === 0) return null;
        let sumSin = 0;
        let sumCos = 0;
        let count = 0;
        const twoPi = 2 * Math.PI;
        for (let i = 0; i < mins.length; i++) {
            const m = Number(mins[i]);
            if (!Number.isFinite(m)) continue;
            const norm = ((m % 1440) + 1440) % 1440;
            const rad = (twoPi * norm) / 1440;
            sumSin += Math.sin(rad);
            sumCos += Math.cos(rad);
            count++;
        }
        if (count === 0) return null;
        const angle = Math.atan2(sumSin, sumCos);
        return (((angle / twoPi) * 1440) + 1440) % 1440;
    }

    function shortestCircularDiff(a, b) {
        const na = Number(a);
        const nb = Number(b);
        if (!Number.isFinite(na) || !Number.isFinite(nb)) return null;
        const ma = ((na % 1440) + 1440) % 1440;
        const mb = ((nb % 1440) + 1440) % 1440;
        const diff = Math.abs(ma - mb);
        return Math.min(diff, 1440 - diff);
    }

    function pearsonCorrelation(x, y) {
        if (!Array.isArray(x) || !Array.isArray(y) || x.length !== y.length || x.length < 3) {
            return 0.0;
        }
        const n = x.length;
        let sumX = 0;
        let sumY = 0;
        for (let i = 0; i < n; i++) {
            sumX += x[i];
            sumY += y[i];
        }
        const mx = sumX / n;
        const my = sumY / n;
        let num = 0;
        let denX = 0;
        let denY = 0;
        for (let i = 0; i < n; i++) {
            const dx = x[i] - mx;
            const dy = y[i] - my;
            num += dx * dy;
            denX += dx * dx;
            denY += dy * dy;
        }
        if (denX <= 0 || denY <= 0) return 0.0;
        const r = num / (Math.sqrt(denX) * Math.sqrt(denY));
        return Number.isFinite(r) ? clamp(r, -1.0, 1.0) : 0.0;
    }

    // -------------------------------------------------------------------------
    // PILAR 1: RECOVERY & READINESS SCORE (0-100%)
    // -------------------------------------------------------------------------

    function getRecoveryZone(score) {
        if (score === null || score === undefined || !Number.isFinite(Number(score))) {
            return {
                zone: "calibrating",
                colorToken: "--accent-fjord",
                bgToken: "--accent-fjord-bg",
                hex: "#1a5470",
                label: "Menunggu Data Pemulihan"
            };
        }
        const s = Number(score);
        if (s >= 67) {
            return {
                zone: "pine",
                colorToken: "--accent-pine",
                bgToken: "--accent-pine-bg",
                hex: "#135e42",
                label: "Prima • Siap Beban Tinggi"
            };
        }
        if (s >= 34) {
            return {
                zone: "ochre",
                colorToken: "--accent-ochre",
                bgToken: "--accent-ochre-bg",
                hex: "#854b07",
                label: "Moderat • Pertahankan Keseimbangan"
            };
        }
        return {
            zone: "oxblood",
            colorToken: "--accent-oxblood",
            bgToken: "--accent-oxblood-bg",
            hex: "#a61f31",
            label: "Rendah • Prioritaskan Pemulihan"
        };
    }

    function computeRecoveryForDay(day, context = {}) {
        if (!day || typeof day !== "object") {
            return {
                calendar_date: null,
                score: null,
                sleepPendingSync: false,
                zone: getRecoveryZone(null),
                components: {},
                availableWeightSum: 0
            };
        }

        const hrvHistory = Array.isArray(context.hrvHistory) ? context.hrvHistory : [];
        const rhrHistory = Array.isArray(context.rhrHistory) ? context.rhrHistory : [];
        const isEffectiveLatest = Boolean(context.isEffectiveLatest);
        const priorDays = Array.isArray(context.priorDays) ? context.priorDays : [];
        const sleepPerfByDate = context.sleepPerfByDate || {};

        const isWhoopPure = context.recoveryMode === "whoop_pure";
        const wHrv = isWhoopPure ? 0.45 : 0.30;
        const wRhr = isWhoopPure ? 0.30 : 0.25;
        const wSleep = isWhoopPure ? 0.20 : 0.25;
        const wBb = isWhoopPure ? 0.0 : 0.15;
        const wStress = 0.05;

        let weightedSum = 0;
        let availWeightSum = 0;

        // 1. S_hrv (weight 0.30)
        const hrvVal = firstFinite(day.hrv_overnight);
        let hrvComp = { available: false, value: null, score: null, zScore: null, baselineCount: hrvHistory.length, label: "Menunggu Export SQLite", calibrating: false };
        if (hrvVal !== null && hrvVal > 0) {
            const statusUpper = String(day.hrv_status || "").toUpperCase();
            let penalty = 0;
            if (statusUpper === "LOW" || statusUpper === "POOR") penalty = 8;
            else if (statusUpper === "UNBALANCED") penalty = 4;

            const nHrv = hrvHistory.length;
            let muHrv;
            let sigmaHrv;
            let calibrating = false;
            let compLabel = statusUpper || "Seimbang";

            if (nHrv >= 5) {
                muHrv = mean(hrvHistory);
                sigmaHrv = safeStd(hrvHistory, 3.5);
            } else {
                const meanPrev = nHrv > 0 ? mean(hrvHistory) : 0;
                muHrv = (nHrv * meanPrev + (5 - nHrv) * 42.0) / 5;
                sigmaHrv = 6.0;
                calibrating = true;
                compLabel = `Kalibrasi HRV (${nHrv}/5 hari)`;
            }
            const zHrv = (hrvVal - muHrv) / sigmaHrv;
            const sHrv = clamp(65 + 17.5 * zHrv - penalty, 0, 100);

            hrvComp = {
                available: true,
                value: hrvVal,
                score: Math.round(sHrv),
                rawScore: sHrv,
                zScore: round2(zHrv),
                baselineMean: round1(muHrv),
                baselineStd: round1(sigmaHrv),
                baselineCount: nHrv,
                penalty,
                calibrating,
                label: compLabel
            };
            weightedSum += wHrv * sHrv;
            availWeightSum += wHrv;
        }

        // 2. S_rhr (weight 0.25)
        const rhrVal = firstFinite(day.resting_hr);
        let rhrComp = { available: false, value: null, score: null, zScore: null, baselineCount: rhrHistory.length, label: "Tidak Tersedia" };
        if (rhrVal !== null && rhrVal > 0) {
            const nRhr = rhrHistory.length;
            let sRhr;
            let zRhr = null;
            let muRhr = null;
            let sigmaRhr = null;
            if (nRhr < 5) {
                sRhr = clamp(100 - (rhrVal - 45) * 2.5, 0, 100);
            } else {
                muRhr = mean(rhrHistory);
                sigmaRhr = safeStd(rhrHistory, 1.5);
                zRhr = (muRhr - rhrVal) / sigmaRhr;
                sRhr = clamp(68 + 16.0 * zRhr, 0, 100);
            }
            rhrComp = {
                available: true,
                value: rhrVal,
                score: Math.round(sRhr),
                rawScore: sRhr,
                zScore: zRhr !== null ? round2(zRhr) : null,
                baselineMean: muRhr !== null ? round1(muRhr) : null,
                baselineStd: sigmaRhr !== null ? round1(sigmaRhr) : null,
                baselineCount: nRhr,
                label: `${Math.round(rhrVal)} bpm`
            };
            weightedSum += wRhr * sRhr;
            availWeightSum += wRhr;
        }

        // 3. S_sleep (weight 0.25) - preserve explicit 0, distinguish live pending sleep vs historical null
        let sleepScoreRef = firstFinite(day.sleep_score);
        let sleepPerfPctRef = null;
        let sleepPendingSync = false;
        let sleepSourceDate = day.calendar_date || null;

        if (sleepScoreRef !== null) {
            const sleepObj = sleepPerfByDate[day.calendar_date];
            if (sleepObj && firstFinite(sleepObj.sleepPerfPct) !== null) {
                sleepPerfPctRef = firstFinite(sleepObj.sleepPerfPct);
            }
        } else if (isEffectiveLatest && priorDays.length > 0) {
            for (let p = priorDays.length - 1; p >= 0; p--) {
                const cand = priorDays[p];
                if (!cand) continue;
                const dayDiff = diffCalendarDays(cand.calendar_date, day.calendar_date);
                if (dayDiff !== null) {
                    if (dayDiff < 1) continue;
                    if (dayDiff > 1) break;
                } else if (p < priorDays.length - 1) {
                    break;
                }
                const candScore = firstFinite(cand.sleep_score);
                if (candScore !== null) {
                    sleepScoreRef = candScore;
                    sleepPendingSync = true;
                    sleepSourceDate = cand.calendar_date || null;
                    const candSleepObj = sleepPerfByDate[cand.calendar_date];
                    if (candSleepObj && firstFinite(candSleepObj.sleepPerfPct) !== null) {
                        sleepPerfPctRef = firstFinite(candSleepObj.sleepPerfPct);
                    }
                    break;
                }
            }
        }

        let sleepComp = { available: false, value: null, score: null, pendingSync: false, sourceDate: null, label: "Tidak Tersedia" };
        if (sleepScoreRef !== null) {
            let sSleep;
            if (sleepScoreRef === 0) {
                sSleep = 0;
            } else if (sleepScoreRef > 0 && sleepPerfPctRef !== null) {
                sSleep = clamp(0.60 * sleepScoreRef + 0.40 * sleepPerfPctRef, 0, 100);
            } else {
                sSleep = clamp(sleepScoreRef, 0, 100);
            }
            sleepComp = {
                available: true,
                value: sleepScoreRef,
                sleepPerfPct: sleepPerfPctRef,
                score: Math.round(sSleep),
                rawScore: sSleep,
                pendingSync: sleepPendingSync,
                sourceDate: sleepSourceDate,
                label: sleepPendingSync ? "Menunggu Sinkron Tidur" : `Skor ${Math.round(sleepScoreRef)}`
            };
            weightedSum += wSleep * sSleep;
            availWeightSum += wSleep;
        }

        // 4. S_bb (weight 0.15) - strict bb_wake on real records; legacy fallback only when bb_wake property is absent
        const hasBbWakeProp = Object.prototype.hasOwnProperty.call(day, "bb_wake");
        const bbMorning = hasBbWakeProp
            ? firstFinite(day.bb_wake)
            : firstFinite(day.body_battery_max, day.body_battery_latest);
        let bbComp = { available: false, value: null, score: null, label: "Tidak Tersedia" };
        if (bbMorning !== null) {
            const sBb = clamp(bbMorning, 0, 100);
            bbComp = {
                available: true,
                value: bbMorning,
                score: Math.round(sBb),
                rawScore: sBb,
                label: `BB ${Math.round(bbMorning)}`
            };
            if (wBb > 0) {
                weightedSum += wBb * sBb;
                availWeightSum += wBb;
            }
        }

        // 5. S_stress (weight 0.05)
        const stressRef = firstFinite(day.avg_sleep_stress, day.avg_stress);
        let stressComp = { available: false, value: null, score: null, label: "Tidak Tersedia" };
        if (stressRef !== null) {
            const sStress = clamp(100 - 1.25 * stressRef, 0, 100);
            stressComp = {
                available: true,
                value: stressRef,
                score: Math.round(sStress),
                rawScore: sStress,
                label: `Stres ${Math.round(stressRef)}`
            };
            weightedSum += wStress * sStress;
            availWeightSum += wStress;
        }

        // Optional WHOOP-Pure respiratory rate spike penalty (|zResp| > 1.8)
        let respPenalty = 0;
        let respZ = null;
        if (isWhoopPure) {
            const respVal = firstFinite(day.sleep_respiration, day.avg_respiration);
            const respHist = Array.isArray(context.respHistory) ? context.respHistory : [];
            if (respVal !== null && respVal > 0 && respHist.length >= 5) {
                const muResp = mean(respHist);
                const sigResp = safeStd(respHist, 0.5);
                respZ = round2((respVal - muResp) / sigResp);
                if (Math.abs(respZ) > 1.8) {
                    respPenalty = Math.min(6, Math.round((Math.abs(respZ) - 1.8) * 5 + 2));
                }
            }
        }

        // Enforce core autonomic gate in BOTH whoop_pure and hybrid modes
        const hasMinimalRecoveryInputs = (rhrComp.available && (hrvComp.available || sleepComp.available)) ||
            (hrvComp.available && sleepComp.available);
        const isPartial = !hasMinimalRecoveryInputs;

        const rawFinalScore = (!isPartial && availWeightSum > 0)
            ? (weightedSum / availWeightSum) - respPenalty
            : null;
        const score = rawFinalScore !== null
            ? Math.round(clamp(rawFinalScore, 0, 100))
            : null;

        return {
            calendar_date: day.calendar_date || null,
            score,
            isPartial,
            recoveryMode: isWhoopPure ? "whoop_pure" : "hybrid",
            respPenalty,
            respZ,
            sleepPendingSync,
            zone: getRecoveryZone(score),
            components: {
                hrv: hrvComp,
                rhr: rhrComp,
                sleep: sleepComp,
                bb: bbComp,
                stress: stressComp
            },
            availableWeightSum: round2(availWeightSum)
        };
    }

    function computeRecoveryHistory(dailyHistory, options = {}) {
        const chronological = sortChronological(dailyHistory);
        const sleepPerfByDate = options.sleepCoachingByDate || {};
        const effectiveLatestIdx = findEffectiveLatestIndex(chronological);

        const resultsChrono = [];
        const byDate = {};

        for (let i = 0; i < chronological.length; i++) {
            const day = chronological[i];
            const hrvHistory = getRollingWindowValues(chronological, i, d => {
                const v = firstFinite(d.hrv_overnight);
                return v !== null && v > 0 ? v : null;
            }, 28);
            const rhrHistory = getRollingWindowValues(chronological, i, d => {
                const v = firstFinite(d.resting_hr);
                return v !== null && v > 0 ? v : null;
            }, 28);
            const respHistory = getRollingWindowValues(chronological, i, d => {
                const v = firstFinite(d.sleep_respiration, d.avg_respiration);
                return v !== null && v > 0 ? v : null;
            }, 28);

            const rec = computeRecoveryForDay(day, {
                hrvHistory,
                rhrHistory,
                respHistory,
                recoveryMode: options.recoveryMode === "whoop_pure" ? "whoop_pure" : "hybrid",
                isEffectiveLatest: i === effectiveLatestIdx,
                priorDays: chronological.slice(Math.max(0, i - 2), i),
                sleepPerfByDate
            });
            resultsChrono.push(rec);
            if (rec.calendar_date) {
                byDate[rec.calendar_date] = rec;
            }
        }

        const descending = [...resultsChrono].reverse();
        const latest = effectiveLatestIdx >= 0 ? resultsChrono[effectiveLatestIdx] : (descending[0] || null);
        return {
            chronological: resultsChrono,
            descending,
            byDate,
            latest
        };
    }

    // -------------------------------------------------------------------------
    // PILAR 2: STRAIN & CARDIOVASCULAR LOAD + ACTIVE ZONE MINUTES
    // -------------------------------------------------------------------------

    function resolveHrZonesProfile(hrZonesProfile) {
        const src = (hrZonesProfile && typeof hrZonesProfile === "object") ? hrZonesProfile : {};
        const d = DEFAULT_HR_ZONES;
        const z2Floor = clamp(firstFinite(src.z2Floor, d.z2Floor), 80, 210);
        const z3Floor = Math.max(z2Floor + 1, firstFinite(src.z3Floor, d.z3Floor));
        const z4Floor = Math.max(z3Floor + 1, firstFinite(src.z4Floor, d.z4Floor));
        const z5Floor = Math.max(z4Floor + 1, firstFinite(src.z5Floor, d.z5Floor));
        const maxHeartRateUsed = Math.max(z5Floor + 1, firstFinite(src.maxHeartRateUsed, d.maxHeartRateUsed));
        return {
            z2Floor,
            z3Floor,
            z4Floor,
            z5Floor,
            maxHeartRateUsed
        };
    }

    function computeActivitySessionStrain(act, rhrDay, hrZones) {
        if (!act || typeof act !== "object") return 0;
        const durationMin = Math.max(0, firstFinite(act.duration_sec, 0) / 60);
        if (durationMin <= 0) return 0;

        const hasZoneSecs = [1, 2, 3, 4, 5].some(z => firstFinite(act[`hr_zone_${z}_sec`]) !== null);
        if (hasZoneSecs) {
            let wSum = 0;
            for (let z = 1; z <= 5; z++) {
                const sec = Math.max(0, firstFinite(act[`hr_zone_${z}_sec`], 0));
                wSum += (sec / 60) * STRAIN_ZONE_WEIGHTS[z - 1];
            }
            return wSum;
        }

        const avgHr = firstFinite(act.avg_hr);
        if (avgHr !== null && avgHr > 0) {
            const hrMax = hrZones.maxHeartRateUsed;
            const rhrSafe = clamp(firstFinite(rhrDay, 55), 30, hrMax - 1);
            const hrr = clamp((avgHr - rhrSafe) / Math.max(1, hrMax - rhrSafe), 0, 1.0);
            return durationMin * (0.64 * Math.exp(1.92 * hrr)) * 0.65;
        }

        const calories = firstFinite(act.calories);
        if (calories !== null && calories > 0) {
            return (calories / 10) * 0.8;
        }

        return durationMin * 0.5;
    }

    function scaleLoadToStrain(rawLoad) {
        const safe = Math.max(0, firstFinite(rawLoad, 0));
        return round1(clamp(21.0 * (1 - Math.exp(-0.036 * Math.pow(safe, 0.72))), 0.0, 21.0));
    }

    function computeActivityStrainSummary(act, rhrDay, hrZonesProfile = null) {
        const hrZones = resolveHrZonesProfile(hrZonesProfile);
        const rawLoad = computeActivitySessionStrain(act, rhrDay, hrZones);
        const sessionStrain = scaleLoadToStrain(rawLoad);
        let strainLevel = "Restorative";
        let colorToken = "--accent-fjord";
        if (sessionStrain >= 18) { strainLevel = "All Out"; colorToken = "--accent-oxblood"; }
        else if (sessionStrain >= 14) { strainLevel = "High"; colorToken = "--accent-terracotta"; }
        else if (sessionStrain >= 10) { strainLevel = "Moderate"; colorToken = "--accent-pine"; }
        return {
            activity_id: act ? act.activity_id : null,
            rawLoad: round2(rawLoad),
            sessionStrain,
            strainLevel,
            colorToken
        };
    }

    function computeStrainWorkoutCoach(dayStrain, optimalRange, rawLoad = null, recoveryObj = null) {
        const s = firstFinite(dayStrain, 0);
        if (!optimalRange || (recoveryObj && (recoveryObj.score === null || recoveryObj.score === undefined))) {
            const comps = (recoveryObj && recoveryObj.components) ? recoveryObj.components : {};
            const missing = [];
            if (!comps.hrv || !comps.hrv.available) missing.push("HRV");
            if (!comps.sleep || !comps.sleep.available) missing.push("Tidur");
            if (!comps.bb || !comps.bb.available) missing.push("Body Battery bangun");
            if (comps.rhr && !comps.rhr.available) missing.push("RHR");
            const missingText = missing.length > 0 ? missing.join(", ") : "HRV, Tidur, Body Battery bangun";
            return {
                mode: "missing_inputs",
                deltaStrain: null,
                headline: "Target Strain Optimal Belum Tersedia",
                guidance: `Rekomendasi durasi latihan ditahan: data ${missingText} belum tersedia pada tanggal ini.`
            };
        }
        const opt = optimalRange;
        if (s > opt.max) {
            return {
                mode: "overreaching",
                deltaStrain: round1(s - opt.max),
                headline: "Overreaching — Prioritaskan Pemulihan",
                guidance: "Beban melebihi zona optimal. Alihkan sisa hari ke pemulihan aktif & targetkan Peak Sleep malam ini."
            };
        }
        if (s >= opt.min) {
            return {
                mode: "optimal",
                deltaStrain: 0,
                headline: "Target Strain Optimal Tercapai",
                guidance: `Beban berada di pita optimal (${opt.min.toFixed(1)}–${opt.max.toFixed(1)}). Pertahankan hidrasi & tidur berkualitas.`
            };
        }
        // Estimate remaining raw load needed to reach optimal min
        const invertStrain = (st) => {
            const c = clamp(st, 0, 20.9) / 21.0;
            const x = -Math.log(Math.max(1e-6, 1 - c)) / 0.036;
            return Math.pow(x, 1 / 0.72);
        };
        const curLoad = rawLoad !== null && Number.isFinite(Number(rawLoad)) ? Math.max(0, Number(rawLoad)) : invertStrain(s);
        const minLoad = invertStrain(opt.min);
        const deltaLoad = Math.max(0, minLoad - curLoad);
        const z2Min = Math.max(10, Math.round(deltaLoad / 1.2));
        const z4Min = Math.max(5, Math.round(deltaLoad / 3.3));
        return {
            mode: "below_target",
            deltaStrain: round1(opt.min - s),
            headline: `Butuh +${(opt.min - s).toFixed(1)} Strain ke Zona Optimal`,
            guidance: `Estimasi: ~${z2Min} mnt Lari/Sepeda Zona 2 atau ~${z4Min} mnt Tempo/Interval Zona 3–4.`
        };
    }

    function computeSleepPlanner(sleepRow, dailyHistory = [], options = {}) {
        const baseNeed = clamp(firstFinite(sleepRow && sleepRow.sleepNeededTonightMin, 450), 420, 630);
        const mode = options.mode === "perform" || options.mode === "get_by" ? options.mode : "peak";
        const factor = mode === "perform" ? 0.85 : (mode === "get_by" ? 0.70 : 1.00);
        const goalSleepMin = Math.round(baseNeed * factor);

        const chrono = sortChronological(dailyHistory).slice(-14);
        const awakeMins = chrono
            .map(d => firstFinite(d && d.awake_sec))
            .filter(v => v !== null && v > 0)
            .map(v => v / 60);
        const avgAwakeBufferMin = awakeMins.length >= 2 ? Math.round(clamp(mean(awakeMins), 5, 45)) : 18;

        let targetWakeMin = 360; // default 06:00
        if (typeof options.wakeTimeStr === "string" && /^\d{2}:\d{2}$/.test(options.wakeTimeStr)) {
            const parts = options.wakeTimeStr.split(":");
            targetWakeMin = clamp(parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10), 0, 1439);
        } else {
            const wakeMins = chrono
                .map(d => getCircularMinutes(d && d.sleep_end_local_ms, d && d.sleep_end_gmt_ms))
                .filter(v => v !== null);
            if (wakeMins.length >= 2) {
                targetWakeMin = Math.round(circularMeanMin(wakeMins)) % 1440;
            }
        }

        const totalInBedMin = goalSleepMin + avgAwakeBufferMin;
        const bedtimeMin = ((targetWakeMin - totalInBedMin) % 1440 + 1440) % 1440;
        const fmtTime = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m % 60)).padStart(2, "0")}`;

        return {
            mode,
            goalLabel: mode === "peak" ? "Peak (100%)" : (mode === "perform" ? "Perform (85%)" : "Get By (70%)"),
            baseNeedMin: Math.round(baseNeed),
            goalSleepMin,
            avgAwakeBufferMin,
            totalInBedMin,
            targetWakeMin,
            targetWakeFormatted: fmtTime(targetWakeMin),
            recommendedBedtimeMin: bedtimeMin,
            recommendedBedtimeFormatted: fmtTime(bedtimeMin)
        };
    }

    function computePerformanceAssessment(analysisResult, dailyHistory = [], perfMetrics = null, windowDays = 7, endDateStr = null) {
        const win = windowDays === 30 ? 30 : 7;
        const sliceUntilEnd = (arr) => {
            if (!endDateStr) return arr;
            const idx = arr.findIndex(r => r && r.calendar_date === endDateStr);
            if (idx >= 0) return arr.slice(0, idx + 1);
            const filtered = arr.filter(r => r && r.calendar_date && r.calendar_date <= endDateStr);
            return filtered.length > 0 ? filtered : arr;
        };
        const recChrono = sliceUntilEnd((analysisResult && analysisResult.recovery && Array.isArray(analysisResult.recovery.chronological))
            ? analysisResult.recovery.chronological : []);
        const strainChrono = sliceUntilEnd((analysisResult && analysisResult.strainAzm && Array.isArray(analysisResult.strainAzm.chronological))
            ? analysisResult.strainAzm.chronological : []);
        const sleepChrono = sliceUntilEnd((analysisResult && analysisResult.sleepCoaching && Array.isArray(analysisResult.sleepCoaching.chronological))
            ? analysisResult.sleepCoaching.chronological : []);
        const dailyChrono = sliceUntilEnd(sortChronological(dailyHistory));

        const recSpan = recChrono.slice(-win);
        const dailySpan = dailyChrono.slice(-win);
        const spanSrc = dailySpan.length ? dailySpan : recSpan;
        const startDt = spanSrc.length ? spanSrc[0].calendar_date : null;
        const endDt = spanSrc.length ? spanSrc[spanSrc.length - 1].calendar_date : null;
        const dateRangeLabel = (startDt && endDt) ? formatShortDateRange(startDt, endDt) : null;

        const recWin = recSpan.filter(r => r && r.score !== null);
        const strainWin = strainChrono.slice(-win).filter(r => r && firstFinite(r.dayStrain) !== null);
        const sleepWin = sleepChrono.slice(-win).filter(r => r && r.sleepPerfPct !== null);

        const recCounts = { pine: 0, ochre: 0, oxblood: 0 };
        recWin.forEach(r => {
            if (r.score >= 67) recCounts.pine++;
            else if (r.score >= 34) recCounts.ochre++;
            else recCounts.oxblood++;
        });
        const recPcts = roundPercentagesLargestRemainder(recCounts);

        const strainCounts = { restorative: 0, moderate: 0, high: 0, all_out: 0 };
        strainWin.forEach(r => {
            const s = Number(r.dayStrain);
            if (s >= 18) strainCounts.all_out++;
            else if (s >= 14) strainCounts.high++;
            else if (s >= 10) strainCounts.moderate++;
            else strainCounts.restorative++;
        });
        const strainPcts = roundPercentagesLargestRemainder(strainCounts);

        const avgRec = recWin.length ? round1(mean(recWin.map(r => r.score))) : null;
        const avgStrain = strainWin.length ? round1(mean(strainWin.map(r => r.dayStrain))) : null;
        const avgSleepPerf = sleepWin.length ? round1(mean(sleepWin.map(r => r.sleepPerfPct))) : null;
        const restVals = sleepWin.map(r => firstFinite(r.restorativePct)).filter(v => v !== null);
        const avgRestorative = restVals.length ? round1(mean(restVals)) : null;
        const consVals = sleepWin.map(r => firstFinite(r.sleepConsistencyPct)).filter(v => v !== null);
        const avgConsistency = consVals.length ? round1(mean(consVals)) : null;

        // 7d vs 28d autonomic deltas
        const rhrW = dailyChrono.slice(-win).map(d => firstFinite(d.resting_hr)).filter(v => v !== null && v > 0);
        const rhr28 = dailyChrono.slice(-28).map(d => firstFinite(d.resting_hr)).filter(v => v !== null && v > 0);
        const hrvW = dailyChrono.slice(-win).map(d => firstFinite(d.hrv_overnight)).filter(v => v !== null && v > 0);
        const hrv28 = dailyChrono.slice(-28).map(d => firstFinite(d.hrv_overnight)).filter(v => v !== null && v > 0);

        const rhrDelta = (rhrW.length && rhr28.length) ? round1(mean(rhrW) - mean(rhr28)) : null;
        const hrvDelta = (hrvW.length && hrv28.length) ? round1(mean(hrvW) - mean(hrv28)) : null;

        const chronAge = firstFinite(perfMetrics && perfMetrics.chronological_age);
        const fitAge = firstFinite(perfMetrics && perfMetrics.fitness_age);
        const ageDiff = (chronAge !== null && fitAge !== null) ? round1(fitAge - chronAge) : null;

        let paceLabel = "Stabil • Kalibrasi Data";
        let paceTone = "--accent-fjord";
        if (avgRec !== null && avgStrain !== null) {
            if (avgRec >= 67 && avgStrain >= 12) { paceLabel = "Peaking • Adaptasi Prima"; paceTone = "--accent-pine"; }
            else if (avgRec < 45 && avgStrain >= 13) { paceLabel = "Overreaching • Butuh Deload"; paceTone = "--accent-oxblood"; }
            else if (avgRec >= 60 && avgStrain < 10) { paceLabel = "Recovering • Siap Tingkatkan Beban"; paceTone = "--accent-fjord"; }
            else { paceLabel = "Adapting • Progres Konsisten"; paceTone = "--accent-ochre"; }
        }

        return {
            windowDays: win,
            dateRangeLabel,
            sampleDays: recWin.length,
            avgRecovery: avgRec,
            avgStrain,
            avgSleepPerf,
            avgRestorative,
            avgConsistency,
            recoveryDist: {
                pine: { count: recCounts.pine, pct: recPcts.pine },
                ochre: { count: recCounts.ochre, pct: recPcts.ochre },
                oxblood: { count: recCounts.oxblood, pct: recPcts.oxblood }
            },
            strainDist: {
                restorative: { count: strainCounts.restorative, pct: strainPcts.restorative },
                moderate: { count: strainCounts.moderate, pct: strainPcts.moderate },
                high: { count: strainCounts.high, pct: strainPcts.high },
                all_out: { count: strainCounts.all_out, pct: strainPcts.all_out }
            },
            rhrDelta,
            hrvDelta,
            ageDiff,
            paceLabel,
            paceTone
        };
    }

    function computeDayStrain(day, dayActivities = [], hrZonesProfile = null) {
        const safeDay = (day && typeof day === "object") ? day : {};
        const acts = Array.isArray(dayActivities) ? dayActivities : [];
        const hrZones = resolveHrZonesProfile(hrZonesProfile);
        const rhrDay = firstFinite(safeDay.resting_hr);

        let wAct = 0;
        let sumActCal = 0;
        const sessionLoads = [];

        for (let i = 0; i < acts.length; i++) {
            const act = acts[i];
            const wSess = computeActivitySessionStrain(act, rhrDay, hrZones);
            wAct += wSess;
            sumActCal += Math.max(0, firstFinite(act && act.calories, 0));
            sessionLoads.push({
                activity_id: act ? act.activity_id : null,
                load: round2(wSess)
            });
        }

        const activeCalNonAct = Math.max(0, firstFinite(safeDay.active_calories, 0) - sumActCal);
        const stepsVal = Math.max(0, firstFinite(safeDay.total_steps, 0));
        const stressVal = Math.max(0, firstFinite(safeDay.avg_stress, 0));

        const wNeat = (activeCalNonAct / 35) + (stepsVal / 1500) + Math.max(0, (stressVal - 20) / 12);
        const rawLoad = Math.max(0, wAct + wNeat);
        const strain = round1(clamp(21.0 * (1 - Math.exp(-0.036 * Math.pow(rawLoad, 0.72))), 0.0, 21.0));

        return {
            calendar_date: safeDay.calendar_date || null,
            dayStrain: strain,
            wAct: round2(wAct),
            wNeat: round2(wNeat),
            rawLoad: round2(rawLoad),
            sessions: sessionLoads
        };
    }

    function computeOptimalStrainRange(recoveryScore, currentStrain = null) {
        const rRef = (recoveryScore !== null && recoveryScore !== undefined && Number.isFinite(Number(recoveryScore)))
            ? clamp(Number(recoveryScore), 0, 100)
            : 50;
        const targetMid = 4.0 + 13.5 * Math.pow(rRef / 100, 1.15);
        const min = round1(clamp(targetMid - 1.8, 2.0, 18.5));
        const max = round1(clamp(targetMid + 1.8, 4.5, 20.5));

        let status = "neutral";
        let statusLabel = "Target Harian";
        let colorToken = "--accent-pine";
        let hex = "#135e42";

        const s = firstFinite(currentStrain);
        if (s !== null) {
            if (s < min) {
                status = "restorative";
                statusLabel = "Restorative / Ringan";
                colorToken = "--accent-fjord";
                hex = "#1a5470";
            } else if (s > max) {
                status = "overreaching";
                statusLabel = "Overreaching";
                if (s - max > 2.5) {
                    colorToken = "--accent-oxblood";
                    hex = "#a61f31";
                } else {
                    colorToken = "--accent-terracotta";
                    hex = "#9e3b18";
                }
            } else {
                status = "optimal";
                statusLabel = "Zona Strain Optimal";
                colorToken = "--accent-pine";
                hex = "#135e42";
            }
        }

        return {
            min,
            max,
            targetMid: round1(targetMid),
            status,
            statusLabel,
            colorToken,
            hex
        };
    }

    function computeActivityAzm(act, hrZones) {
        if (!act || typeof act !== "object") return { azm: 0, path: "none" };

        const hasHrZones = [2, 3, 4, 5].some(z => firstFinite(act[`hr_zone_${z}_sec`]) !== null);
        if (hasHrZones) {
            const z2 = Math.max(0, firstFinite(act.hr_zone_2_sec, 0));
            const z3 = Math.max(0, firstFinite(act.hr_zone_3_sec, 0));
            const z4 = Math.max(0, firstFinite(act.hr_zone_4_sec, 0));
            const z5 = Math.max(0, firstFinite(act.hr_zone_5_sec, 0));
            return {
                azm: (z2 / 60) + 2 * ((z3 + z4 + z5) / 60),
                path: "A1_hr_zones"
            };
        }

        if (firstFinite(act.moderate_intensity_min) !== null || firstFinite(act.vigorous_intensity_min) !== null) {
            const mod = Math.max(0, firstFinite(act.moderate_intensity_min, 0));
            const vig = Math.max(0, firstFinite(act.vigorous_intensity_min, 0));
            return {
                azm: mod + 2 * vig,
                path: "A2_intensity_min"
            };
        }

        const avgHr = firstFinite(act.avg_hr);
        const durSec = Math.max(0, firstFinite(act.duration_sec, 0));
        if (avgHr !== null && durSec > 0) {
            if (avgHr >= hrZones.z3Floor) {
                return { azm: 2 * (durSec / 60), path: "C_avg_hr" };
            }
            if (avgHr >= hrZones.z2Floor) {
                return { azm: 1 * (durSec / 60), path: "C_avg_hr" };
            }
        }
        return { azm: 0, path: "C_below_z2" };
    }

    function computeActiveZoneMinutes(day, dayActivities = [], hrZonesProfile = null) {
        const safeDay = (day && typeof day === "object") ? day : {};
        const acts = Array.isArray(dayActivities) ? dayActivities : [];
        const hrZones = resolveHrZonesProfile(hrZonesProfile);

        let rawActSum = 0;
        const sessions = [];
        for (let i = 0; i < acts.length; i++) {
            const res = computeActivityAzm(acts[i], hrZones);
            rawActSum += res.azm;
            sessions.push({
                activity_id: acts[i] ? acts[i].activity_id : null,
                azm: Math.round(res.azm),
                path: res.path
            });
        }
        const azmActSum = Math.round(rawActSum);

        let azmDailyGarmin = null;
        if (firstFinite(safeDay.moderate_intensity_min) !== null || firstFinite(safeDay.vigorous_intensity_min) !== null) {
            const mod = Math.max(0, firstFinite(safeDay.moderate_intensity_min, 0));
            const vig = Math.max(0, firstFinite(safeDay.vigorous_intensity_min, 0));
            azmDailyGarmin = Math.round(mod + 2 * vig);
        }

        const azmDay = azmDailyGarmin !== null ? Math.max(azmDailyGarmin, azmActSum) : azmActSum;
        const source = azmDailyGarmin !== null
            ? (azmDailyGarmin >= azmActSum ? "B_daily_garmin" : "A_activities_max")
            : "A_activities_only";

        return {
            calendar_date: safeDay.calendar_date || null,
            azmDay,
            azmDailyGarmin,
            azmActSum,
            source,
            sessions
        };
    }

    function computeStrainAndAzmHistory(dailyHistory, activities = [], hrZonesProfile = null) {
        const chronological = sortChronological(dailyHistory);
        const actMap = groupActivitiesByDate(activities);
        const hrZones = resolveHrZonesProfile(hrZonesProfile);
        const effectiveLatestIdx = findEffectiveLatestIndex(chronological);

        const chronoResults = [];
        const byDate = {};

        for (let i = 0; i < chronological.length; i++) {
            const day = chronological[i];
            const dateStr = day.calendar_date || null;
            const dayActs = dateStr ? (actMap.get(dateStr) || []) : [];

            const strainRes = computeDayStrain(day, dayActs, hrZones);
            const azmRes = computeActiveZoneMinutes(day, dayActs, hrZones);

            const entry = {
                calendar_date: dateStr,
                dayStrain: strainRes.dayStrain,
                wAct: strainRes.wAct,
                wNeat: strainRes.wNeat,
                rawLoad: strainRes.rawLoad,
                azmDay: azmRes.azmDay,
                azmDailyGarmin: azmRes.azmDailyGarmin,
                azmActSum: azmRes.azmActSum,
                azmSource: azmRes.source,
                activityCount: dayActs.length,
                optimalRange: null
            };
            chronoResults.push(entry);
            if (dateStr) byDate[dateStr] = entry;
        }

        // Weekly AZM summaries anchored to latest valid date
        const anchorDay = effectiveLatestIdx >= 0 ? chronological[effectiveLatestIdx] : null;
        const anchorDateStr = anchorDay ? anchorDay.calendar_date : null;
        const anchorMs = parseYMDToUTCMs(anchorDateStr);

        let currentWeekAzm = 0;
        let rolling7Azm = 0;
        let weekStartDate = null;
        let weekEndDate = null;

        if (anchorMs !== null) {
            const anchorDateObj = new Date(anchorMs);
            const offsetFromMonday = (anchorDateObj.getUTCDay() + 6) % 7;
            const weekStartMs = anchorMs - offsetFromMonday * 86400000;
            const weekEndMs = weekStartMs + 6 * 86400000;
            weekStartDate = new Date(weekStartMs).toISOString().slice(0, 10);
            weekEndDate = new Date(weekEndMs).toISOString().slice(0, 10);

            for (let i = 0; i < chronoResults.length; i++) {
                const row = chronoResults[i];
                const ms = parseYMDToUTCMs(row.calendar_date);
                if (ms === null) continue;
                if (ms >= weekStartMs && ms <= weekEndMs) {
                    currentWeekAzm += row.azmDay;
                }
                const diffFromAnchor = Math.round((anchorMs - ms) / 86400000);
                if (diffFromAnchor >= 0 && diffFromAnchor < 7) {
                    rolling7Azm += row.azmDay;
                }
            }
        } else {
            const last7 = chronoResults.slice(-7);
            for (let i = 0; i < last7.length; i++) {
                currentWeekAzm += last7[i].azmDay;
                rolling7Azm += last7[i].azmDay;
            }
        }

        const descending = [...chronoResults].reverse();
        const latest = effectiveLatestIdx >= 0 ? chronoResults[effectiveLatestIdx] : (descending[0] || null);

        return {
            chronological: chronoResults,
            descending,
            byDate,
            latest,
            hrZones,
            weeklyAzm: {
                target: 150,
                currentWeekAzm,
                rolling7Azm,
                weekStartDate,
                weekEndDate,
                pct: Math.round((currentWeekAzm / 150) * 100),
                summaryLabel: `Minggu Ini (Sen-Min): ${currentWeekAzm} / 150 AZM`,
                rolling7Label: `7H Terakhir: ${rolling7Azm} AZM`
            }
        };
    }

    // -------------------------------------------------------------------------
    // PILAR 3: SLEEP COACHING, DEBT & CIRCULAR CONSISTENCY
    // -------------------------------------------------------------------------

    function hasValidSleepDuration(day) {
        if (!day || typeof day !== "object") return false;
        const totalSec = firstFinite(day.total_sleep_sec, 0);
        if (totalSec > 0) return true;
        const deep = Math.max(0, firstFinite(day.deep_sleep_sec, 0));
        const rem = Math.max(0, firstFinite(day.rem_sleep_sec, 0));
        const light = Math.max(0, firstFinite(day.light_sleep_sec, 0));
        if ((deep + rem + light) > 0) return true;
        const sleepingSec = firstFinite(day.sleeping_seconds, 0);
        const sleepScore = firstFinite(day.sleep_score);
        return sleepingSec >= 7200 && sleepScore !== null;
    }

    function getActualSleepSec(day) {
        if (!day || typeof day !== "object") return null;
        const totalSec = firstFinite(day.total_sleep_sec);
        if (totalSec !== null && totalSec > 0) return totalSec;
        const deep = Math.max(0, firstFinite(day.deep_sleep_sec, 0));
        const rem = Math.max(0, firstFinite(day.rem_sleep_sec, 0));
        const light = Math.max(0, firstFinite(day.light_sleep_sec, 0));
        if ((deep + rem + light) > 0) return deep + rem + light;
        const hasTotalField = day.total_sleep_sec !== null && day.total_sleep_sec !== undefined;
        const hasAwakeField = day.awake_sec !== null && day.awake_sec !== undefined;
        if (!hasTotalField && !hasAwakeField && hasValidSleepDuration(day)) {
            const sleepingSec = firstFinite(day.sleeping_seconds);
            if (sleepingSec !== null && sleepingSec > 0) return sleepingSec;
        }
        return null;
    }

    function getSessionSleepSec(day) {
        if (!day || typeof day !== "object") return null;
        const actualSec = getActualSleepSec(day);
        const sleepingSec = Math.max(0, firstFinite(day.sleeping_seconds, 0));
        const awakeSec = Math.max(0, firstFinite(day.awake_sec, 0));
        if (actualSec !== null && actualSec > 0) {
            return Math.max(actualSec + awakeSec, sleepingSec);
        }
        return (sleepingSec > 0 && hasValidSleepDuration(day)) ? sleepingSec : null;
    }

    function computeSleepEfficiency(day) {
        if (!day || typeof day !== "object") {
            return {
                actualSec: null,
                sessionSec: null,
                pct: null,
                status: "unavailable",
                label: "Efisiensi Tidak Tersedia"
            };
        }
        const totalSleepSec = firstFinite(day.total_sleep_sec);
        const sleepingSec = Math.max(0, firstFinite(day.sleeping_seconds, 0));
        const deep = Math.max(0, firstFinite(day.deep_sleep_sec, 0));
        const rem = Math.max(0, firstFinite(day.rem_sleep_sec, 0));
        const light = Math.max(0, firstFinite(day.light_sleep_sec, 0));
        const awakeSec = Math.max(0, firstFinite(day.awake_sec, 0));
        const hasStages = deep > 0 || rem > 0 || light > 0;
        const actualSec = getActualSleepSec(day);

        // Pre-clamp conflict detection BEFORE clamping sessionSec
        const isInconsistent =
            (sleepingSec > 0 && actualSec !== null && actualSec > sleepingSec) ||
            (hasStages && totalSleepSec !== null && totalSleepSec > 0 && Math.abs((deep + rem + light) - totalSleepSec) > 300);

        if (isInconsistent) {
            return {
                actualSec,
                sessionSec: sleepingSec > 0 ? sleepingSec : (actualSec !== null ? actualSec + awakeSec : null),
                pct: null,
                status: "inconsistent",
                label: "Data Tidur Tidak Konsisten"
            };
        }

        const sessionSec = (actualSec !== null && actualSec > 0)
            ? Math.max(actualSec + awakeSec, sleepingSec)
            : null;

        if (actualSec === null || actualSec <= 0 || sessionSec === null || sessionSec < actualSec) {
            return {
                actualSec: null,
                sessionSec: null,
                pct: null,
                status: "unavailable",
                label: "Efisiensi Tidak Tersedia"
            };
        }

        const pct = Math.round((actualSec / sessionSec) * 100);
        if (pct >= 85) {
            return { actualSec, sessionSec, pct, status: "good", label: "Efisiensi Baik" };
        }
        if (pct >= 75) {
            return { actualSec, sessionSec, pct, status: "moderate", label: "Efisiensi Sedang" };
        }
        return { actualSec, sessionSec, pct, status: "low", label: "Efisiensi Rendah" };
    }

    function getSleepPerfCategory(pct) {
        if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) {
            return { colorToken: "--accent-fjord", hex: "#1a5470", label: "Data Tidur Tidak Lengkap" };
        }
        const v = Number(pct);
        if (v >= 85) return { colorToken: "--accent-pine", hex: "#135e42", label: "Optimal" };
        if (v >= 70) return { colorToken: "--accent-fjord", hex: "#1a5470", label: "Baik" };
        if (v >= 55) return { colorToken: "--accent-ochre", hex: "#854b07", label: "Cukup / Perlu Tambahan" };
        return { colorToken: "--accent-oxblood", hex: "#a61f31", label: "Defisit Tinggi" };
    }

    function computeSleepCoaching(dailyHistory, strainByDate = {}) {
        const chronological = sortChronological(dailyHistory);
        const effectiveLatestIdx = findEffectiveLatestIndex(chronological);

        const strainAdd = (strainVal) => {
            const s = firstFinite(strainVal);
            return s !== null ? Math.min(45, Math.max(0, (s - 10) * 4.5)) : 0;
        };

        let prevDebt = 0;
        const validScheduleHistory = []; // { bedMin, wakeMin }
        const chronoResults = [];
        const byDate = {};

        for (let i = 0; i < chronological.length; i++) {
            const day = chronological[i];
            const dateStr = day.calendar_date || null;
            const prevDay = i > 0 ? chronological[i - 1] : null;
            const prevStrainObj = prevDay && prevDay.calendar_date ? strainByDate[prevDay.calendar_date] : null;
            const prevStrain = prevStrainObj ? firstFinite(prevStrainObj.dayStrain) : null;

            // 1. Sleep_Needed_LastNight_min_t
            const exportedNeed = firstFinite(day.sleep_need_min);
            const sleepNeededLastNightMin = (exportedNeed !== null && exportedNeed > 0)
                ? Math.round(exportedNeed)
                : Math.round(clamp(450 + 0.35 * prevDebt + strainAdd(prevStrain), 420, 630));

            // 2. Sleep_Perf_Pct_t & Restorative_Pct_t (unified actual sleep duration)
            const actualSec = getActualSleepSec(day);
            const validDuration = actualSec !== null && actualSec > 0;
            let sleepActualMin = null;
            let sleepPerfPct = null;
            let restorativePct = null;

            if (validDuration) {
                const primarySleepSec = actualSec;
                sleepActualMin = round1(actualSec / 60);
                const rDur = clamp((sleepActualMin / Math.max(1, sleepNeededLastNightMin)) * 100, 0, 100);

                const deepRaw = firstFinite(day.deep_sleep_sec);
                const remRaw = firstFinite(day.rem_sleep_sec);
                if (deepRaw !== null && remRaw !== null && deepRaw >= 0 && remRaw >= 0) {
                    const lightRaw = Math.max(0, firstFinite(day.light_sleep_sec, 0));
                    const denomSec = Math.max(1, primarySleepSec > 0 ? primarySleepSec : (deepRaw + remRaw + lightRaw));
                    restorativePct = round1(clamp(((deepRaw + remRaw) / denomSec) * 100, 0, 100));
                    const scoreRest = clamp((restorativePct / 40) * 100, 0, 100);
                    sleepPerfPct = Math.round(clamp(0.75 * rDur + 0.25 * scoreRest, 0, 100));
                } else {
                    sleepPerfPct = Math.round(rDur);
                }
            }

            // 3. Sleep_Debt_min_t (EWMA)
            let sleepDebtMin;
            let deficitMin = null;
            if (validDuration && sleepActualMin !== null) {
                deficitMin = round1(450 - sleepActualMin);
                sleepDebtMin = Math.round(clamp(0.78 * prevDebt + deficitMin, 0, 480));
            } else {
                sleepDebtMin = Math.round(0.78 * prevDebt);
            }
            prevDebt = sleepDebtMin;

            // 4. Sleep_Consistency_Pct_t (Circular timestamp schedule vs duration fallback)
            const bedMin = getCircularMinutes(day.sleep_start_local_ms, day.sleep_start_gmt_ms);
            const wakeMin = getCircularMinutes(day.sleep_end_local_ms, day.sleep_end_gmt_ms);
            const hasTimestamp = validDuration && bedMin !== null && wakeMin !== null;

            let sleepConsistencyPct = null;
            let consistencyMode = "calibrating";
            let consistencyLabel = "Kalibrasi Jadwal (< 2 malam)";

            if (hasTimestamp && validScheduleHistory.length >= 1) {
                const refWindow = validScheduleHistory.slice(-4);
                const muBed = circularMeanMin(refWindow.map(x => x.bedMin));
                const muWake = circularMeanMin(refWindow.map(x => x.wakeMin));
                const diffBed = shortestCircularDiff(bedMin, muBed);
                const diffWake = shortestCircularDiff(wakeMin, muWake);
                const deltaSched = (diffBed + diffWake) / 2;
                sleepConsistencyPct = Math.round(clamp(100 - 0.65 * deltaSched, 0, 100));
                consistencyMode = "schedule";
                consistencyLabel = "Konsistensi Jadwal Tidur & Bangun";
            } else {
                // Collect valid duration nights in last 7 days up to i (inclusive)
                const recentDurs = [];
                if (sleepActualMin !== null) recentDurs.push(sleepActualMin);
                const curMs = parseYMDToUTCMs(dateStr);
                for (let j = i - 1; j >= 0; j--) {
                    const prevRow = chronoResults[j];
                    if (!prevRow) continue;
                    if (curMs !== null) {
                        const prevMs = parseYMDToUTCMs(prevRow.calendar_date);
                        if (prevMs !== null && Math.round((curMs - prevMs) / 86400000) > 6) break;
                    } else if (i - j > 6) {
                        break;
                    }
                    if (prevRow.sleepActualMin !== null) {
                        recentDurs.push(prevRow.sleepActualMin);
                    }
                }
                if (recentDurs.length >= 2) {
                    const stdDur = safeStd(recentDurs, 0);
                    const meanDur = Math.max(1, mean(recentDurs));
                    sleepConsistencyPct = Math.round(100 - clamp((stdDur / meanDur) * 100 * 1.5, 0, 100));
                    consistencyMode = "duration_fallback";
                    consistencyLabel = "Konsistensi Durasi (Export Timestamp untuk Jadwal)";
                }
            }

            if (hasTimestamp) {
                validScheduleHistory.push({ bedMin, wakeMin });
            }

            const curStrainObj = dateStr ? strainByDate[dateStr] : null;
            const curStrain = curStrainObj ? firstFinite(curStrainObj.dayStrain) : null;
            const debtRepaymentMin = Math.round(0.35 * sleepDebtMin);
            const strainExtraRaw = strainAdd(curStrain);
            const strainExtraMin = Math.round(strainExtraRaw);
            const sleepNeededTonightMin = Math.round(clamp(450 + 0.35 * sleepDebtMin + strainExtraRaw, 420, 630));

            const row = {
                calendar_date: dateStr,
                hasValidSleepDuration: validDuration,
                sleepNeededLastNightMin,
                sleepNeededTonightMin,
                strainExtraMin,
                debtRepaymentMin,
                sleepActualMin,
                sleepPerfPct,
                sleepPerfCategory: getSleepPerfCategory(sleepPerfPct),
                restorativePct,
                deficitMin,
                sleepDebtMin,
                bedMin,
                wakeMin,
                sleepConsistencyPct,
                consistencyMode,
                consistencyLabel
            };
            chronoResults.push(row);
            if (dateStr) byDate[dateStr] = row;
        }

        const descending = [...chronoResults].reverse();
        const latest = effectiveLatestIdx >= 0 ? chronoResults[effectiveLatestIdx] : (descending[0] || null);
        const tonightNeededMin = latest ? latest.sleepNeededTonightMin : 450;

        return {
            chronological: chronoResults,
            descending,
            byDate,
            latest,
            tonightNeededMin
        };
    }

    // -------------------------------------------------------------------------
    // PILAR 4: HEALTH MONITOR BASELINES (RHR, HRV, SpO2, RESPIRATION, SLEEP STRESS)
    // -------------------------------------------------------------------------

    function extractHealthMetricProvenance(day, metricKey) {
        if (!day || typeof day !== "object") {
            return { value: null, isPrimary: false, isFallback: false, sourceField: null, sourceLabel: "Data harian tidak tersedia" };
        }
        if (metricKey === "rhr") {
            const v = firstFinite(day.resting_hr);
            return (v !== null && v > 0)
                ? { value: v, isPrimary: true, isFallback: false, sourceField: "resting_hr", sourceLabel: "Resting HR harian (resting_hr)" }
                : { value: null, isPrimary: false, isFallback: false, sourceField: null, sourceLabel: "Resting HR tidak tersedia pada tanggal ini" };
        }
        if (metricKey === "hrv") {
            const v = firstFinite(day.hrv_overnight);
            return (v !== null && v > 0)
                ? { value: v, isPrimary: true, isFallback: false, sourceField: "hrv_overnight", sourceLabel: "HRV Overnight saat tidur (hrv_overnight)" }
                : { value: null, isPrimary: false, isFallback: false, sourceField: null, sourceLabel: "HRV Overnight tidak tersedia pada tanggal ini" };
        }
        if (metricKey === "spo2") {
            const p = firstFinite(day.sleep_spo2);
            if (p !== null && p > 0) {
                return { value: p, isPrimary: true, isFallback: false, sourceField: "sleep_spo2", sourceLabel: "SpO2 Tidur malam (sleep_spo2)" };
            }
            const fb = firstFinite(day.avg_spo2);
            if (fb !== null && fb > 0) {
                return { value: fb, isPrimary: false, isFallback: true, sourceField: "avg_spo2", sourceLabel: "SpO2 Harian (avg_spo2 — fallback karena sleep_spo2 tidak tersedia)" };
            }
            return { value: null, isPrimary: false, isFallback: false, sourceField: null, sourceLabel: "SpO2 Tidur maupun SpO2 Harian tidak tersedia" };
        }
        if (metricKey === "respiration") {
            const p = firstFinite(day.sleep_respiration);
            if (p !== null && p > 0) {
                return { value: p, isPrimary: true, isFallback: false, sourceField: "sleep_respiration", sourceLabel: "Laju Pernapasan saat tidur (sleep_respiration)" };
            }
            const fb = firstFinite(day.avg_respiration);
            if (fb !== null && fb > 0) {
                return { value: fb, isPrimary: false, isFallback: true, sourceField: "avg_respiration", sourceLabel: "Laju Pernapasan harian (avg_respiration — fallback karena sleep_respiration kosong)" };
            }
            return { value: null, isPrimary: false, isFallback: false, sourceField: null, sourceLabel: "Laju Pernapasan tidak tersedia" };
        }
        if (metricKey === "sleep_stress") {
            const p = firstFinite(day.avg_sleep_stress);
            if (p !== null && p >= 0) {
                return { value: p, isPrimary: true, isFallback: false, sourceField: "avg_sleep_stress", sourceLabel: "Sleep Stress malam (avg_sleep_stress)" };
            }
            const fb = firstFinite(day.avg_stress);
            if (fb !== null && fb >= 0) {
                return { value: fb, isPrimary: false, isFallback: true, sourceField: "avg_stress", sourceLabel: "Stres Harian siang (avg_stress — fallback; nilai tidur malam tidak tersedia)" };
            }
            return { value: null, isPrimary: false, isFallback: false, sourceField: null, sourceLabel: "Sleep Stress maupun Stres Harian tidak tersedia" };
        }
        return { value: null, isPrimary: false, isFallback: false, sourceField: null, sourceLabel: "Metrik tidak dikenal" };
    }

    function extractHealthMetricValue(day, metricKey) {
        return extractHealthMetricProvenance(day, metricKey).value;
    }

    function evaluateHealthMetricStatus(spec, value, zScore) {
        if (spec.direction === "two_sided") {
            const absZ = Math.abs(zScore);
            if (absZ <= 1.2) return { status: "ok", statusLabel: "Dalam Rentang", colorToken: "--accent-pine" };
            if (absZ <= 2.0) return { status: "warning", statusLabel: "Waspada Deviasi", colorToken: "--accent-ochre" };
            return { status: "out_of_range", statusLabel: "Di Luar Baseline", colorToken: "--accent-oxblood" };
        }
        if (spec.direction === "high_bad") {
            if (zScore <= 1.0) return { status: "ok", statusLabel: "Dalam Rentang", colorToken: "--accent-pine" };
            if (zScore <= 1.8) return { status: "warning", statusLabel: "Meningkat", colorToken: "--accent-ochre" };
            return { status: "out_of_range", statusLabel: "Tinggi (Out of Range)", colorToken: "--accent-oxblood" };
        }
        if (spec.direction === "one_tailed_low_bad") {
            if (spec.key === "spo2" && value < 92) {
                return { status: "out_of_range", statusLabel: "Rendah (Out of Range)", colorToken: "--accent-oxblood" };
            }
            if (zScore < -1.8) return { status: "out_of_range", statusLabel: "Rendah (Out of Range)", colorToken: "--accent-oxblood" };
            if (zScore < -1.0) return { status: "warning", statusLabel: "Menurun", colorToken: "--accent-ochre" };
            if (zScore > 1.0) return { status: "ok", statusLabel: "Optimal (Di Atas Baseline)", colorToken: "--accent-pine" };
            return { status: "ok", statusLabel: "Dalam Rentang", colorToken: "--accent-pine" };
        }
        // low_bad: HRV
        if (spec.key === "spo2" && value < 92) {
            return { status: "out_of_range", statusLabel: "Rendah (Out of Range)", colorToken: "--accent-oxblood" };
        }
        if (zScore >= -1.0) return { status: "ok", statusLabel: "Dalam Rentang", colorToken: "--accent-pine" };
        if (zScore >= -1.8) return { status: "warning", statusLabel: "Menurun", colorToken: "--accent-ochre" };
        return { status: "out_of_range", statusLabel: "Rendah (Out of Range)", colorToken: "--accent-oxblood" };
    }

    function computeHealthMonitorBaselines(dailyHistory) {
        const chronological = sortChronological(dailyHistory);
        const effectiveLatestIdx = findEffectiveLatestIndex(chronological);

        // Check whether each metric ever exists in payload to distinguish missing SQLite export vs single-day gap
        const fieldPresentInPayload = {};
        for (let s = 0; s < HEALTH_MONITOR_SPECS.length; s++) {
            const key = HEALTH_MONITOR_SPECS[s].key;
            fieldPresentInPayload[key] = chronological.some(d => extractHealthMetricValue(d, key) !== null);
        }

        const chronoResults = [];
        const byDate = {};

        for (let i = 0; i < chronological.length; i++) {
            const day = chronological[i];
            const dateStr = day.calendar_date || null;
            const metricsList = [];
            const metricsMap = {};

            let availableCount = 0;
            let okCount = 0;
            let warningCount = 0;
            let outOfRangeCount = 0;

            const priorWinStartIdx = Math.max(0, i - 28);
            const priorWinEndIdx = i - 1;
            const baselineStartDate = priorWinEndIdx >= priorWinStartIdx && chronological[priorWinStartIdx]
                ? (chronological[priorWinStartIdx].calendar_date || null)
                : null;
            const baselineEndDate = priorWinEndIdx >= priorWinStartIdx && chronological[priorWinEndIdx]
                ? (chronological[priorWinEndIdx].calendar_date || null)
                : null;
            const baselineRangeLabel = (baselineStartDate && baselineEndDate)
                ? formatShortDateRange(baselineStartDate, baselineEndDate)
                : "Menunggu riwayat pembanding";

            for (let s = 0; s < HEALTH_MONITOR_SPECS.length; s++) {
                const spec = HEALTH_MONITOR_SPECS[s];
                const prov = extractHealthMetricProvenance(day, spec.key);
                const curVal = prov.value;
                const baselineVals = getRollingWindowValues(
                    chronological,
                    i,
                    d => extractHealthMetricValue(d, spec.key),
                    28
                );

                // Collect up to 14 recent valid points ending at i for sparkline rendering
                const recent14 = [];
                for (let j = Math.max(0, i - 13); j <= i; j++) {
                    const rv = extractHealthMetricValue(chronological[j], spec.key);
                    if (rv !== null) recent14.push(rv);
                }

                let item;
                if (curVal === null) {
                    const missingReason = fieldPresentInPayload[spec.key]
                        ? "Belum Ada Data Hari Ini"
                        : "Menunggu Export SQLite";
                    item = {
                        key: spec.key,
                        label: spec.label,
                        unit: spec.unit,
                        direction: spec.direction,
                        value: null,
                        baselineMean: null,
                        baselineStd: null,
                        bandLow: null,
                        bandHigh: null,
                        zScore: null,
                        historyCount: baselineVals.length,
                        baselineStartDate,
                        baselineEndDate,
                        baselineRangeLabel,
                        provenance: prov,
                        availabilityStatus: "Data Kosong",
                        sigmaFloor: spec.sigmaFloor,
                        status: fieldPresentInPayload[spec.key] ? "missing_today" : "pending_export",
                        statusLabel: missingReason,
                        colorToken: "--text-muted",
                        recent14
                    };
                } else if (baselineVals.length < 5) {
                    item = {
                        key: spec.key,
                        label: spec.label,
                        unit: spec.unit,
                        direction: spec.direction,
                        value: round1(curVal),
                        baselineMean: null,
                        baselineStd: null,
                        bandLow: null,
                        bandHigh: null,
                        zScore: null,
                        historyCount: baselineVals.length,
                        baselineStartDate,
                        baselineEndDate,
                        baselineRangeLabel,
                        provenance: prov,
                        availabilityStatus: "Parsial",
                        sigmaFloor: spec.sigmaFloor,
                        status: "calibrating",
                        statusLabel: `Kalibrasi (${baselineVals.length}/5 hari)`,
                        colorToken: "--accent-fjord",
                        recent14
                    };
                } else {
                    const mu = mean(baselineVals);
                    const sigma = safeStd(baselineVals, spec.sigmaFloor);
                    const zScore = (curVal - mu) / sigma;
                    const evalRes = evaluateHealthMetricStatus(spec, curVal, zScore);

                    availableCount++;
                    if (evalRes.status === "ok") okCount++;
                    else if (evalRes.status === "warning") warningCount++;
                    else if (evalRes.status === "out_of_range") outOfRangeCount++;

                    item = {
                        key: spec.key,
                        label: spec.label,
                        unit: spec.unit,
                        direction: spec.direction,
                        value: round1(curVal),
                        baselineMean: round1(mu),
                        baselineStd: round2(sigma),
                        bandLow: round1(mu - sigma),
                        bandHigh: round1(mu + sigma),
                        zScore: round2(zScore),
                        historyCount: baselineVals.length,
                        baselineStartDate,
                        baselineEndDate,
                        baselineRangeLabel,
                        provenance: prov,
                        availabilityStatus: prov.isFallback ? "Parsial" : "Tersedia",
                        sigmaFloor: spec.sigmaFloor,
                        status: evalRes.status,
                        statusLabel: evalRes.statusLabel,
                        colorToken: evalRes.colorToken,
                        recent14
                    };
                }

                metricsList.push(item);
                metricsMap[spec.key] = item;
            }

            let summaryStatus = "ok";
            let summaryLabel = `Semua Metrik Dalam Baseline (${availableCount}/5 Metrik)`;
            let summaryColorToken = "--accent-pine";

            if (availableCount === 0) {
                summaryStatus = "calibrating";
                summaryLabel = "Baseline Sedang Dikalibrasi";
                summaryColorToken = "--accent-fjord";
            } else if (outOfRangeCount >= 2 || (outOfRangeCount === 1 && warningCount >= 2)) {
                summaryStatus = "systemic_alert";
                summaryLabel = "Peringatan Sistemik: Pertimbangkan Hari Istirahat";
                summaryColorToken = "--accent-oxblood";
            } else if (outOfRangeCount === 1 || warningCount >= 1) {
                summaryStatus = "attention";
                summaryLabel = `${outOfRangeCount + warningCount} Metrik Perlu Perhatian`;
                summaryColorToken = "--accent-ochre";
            }

            const row = {
                calendar_date: dateStr,
                metrics: metricsMap,
                metricsList,
                skinTemp: {
                    key: "skin_temp",
                    label: "Skin Temp",
                    available: false,
                    status: "unsupported",
                    statusLabel: "Sensor Tidak Tersedia (Forerunner 165)"
                },
                summary: {
                    availableCount,
                    okCount,
                    warningCount,
                    outOfRangeCount,
                    status: summaryStatus,
                    statusLabel: summaryLabel,
                    colorToken: summaryColorToken
                }
            };
            chronoResults.push(row);
            if (dateStr) byDate[dateStr] = row;
        }

        const descending = [...chronoResults].reverse();
        const latest = effectiveLatestIdx >= 0 ? chronoResults[effectiveLatestIdx] : (descending[0] || null);
        return {
            chronological: chronoResults,
            descending,
            byDate,
            latest
        };
    }

    function evaluateActivityAgainstGoal(activity, goalKey = null, hrZonesProfile = null) {
        const a = (activity && typeof activity === "object") ? activity : {};
        const hrZones = resolveHrZonesProfile(hrZonesProfile);
        const typeKey = String(a.activity_type || "").toLowerCase();
        const isStrength = typeKey === "strength_training";

        const availableGoals = isStrength
            ? [{ key: "strength", label: "Strength" }]
            : [
                { key: "easy_zone2", label: "Easy / Zone 2" },
                { key: "tempo", label: "Tempo" },
                { key: "interval", label: "Interval" },
                { key: "long_run", label: "Long Run" }
            ];

        const durSec = Math.max(0, firstFinite(a.duration_sec, 0));
        const avgHr = firstFinite(a.avg_hr);
        const maxHr = firstFinite(a.max_hr);
        const aerobicTE = firstFinite(a.aerobic_training_effect, 0);
        const anaerobicTE = firstFinite(a.anaerobic_training_effect, 0);
        const teLabel = String(a.training_effect_label || "").toUpperCase();

        // Auto-default goal selection
        let defaultGoal = isStrength ? "strength" : "easy_zone2";
        if (!isStrength) {
            if (teLabel.includes("INTERVAL") || teLabel.includes("VO2MAX") || teLabel.includes("ANAEROBIC") || anaerobicTE >= 2.0) {
                defaultGoal = "interval";
            } else if (teLabel.includes("TEMPO") || teLabel.includes("THRESHOLD") || teLabel.includes("LACTATE") || (avgHr !== null && avgHr >= hrZones.z4Floor)) {
                defaultGoal = "tempo";
            } else if (durSec >= 2700 && ((avgHr !== null && avgHr < hrZones.z3Floor) || teLabel === "AEROBIC_BASE")) {
                defaultGoal = "long_run";
            } else {
                defaultGoal = "easy_zone2";
            }
        }

        const validGoalKeys = availableGoals.map(g => g.key);
        const selectedGoal = (goalKey && validGoalKeys.includes(goalKey)) ? goalKey : defaultGoal;
        const selectedGoalLabel = (availableGoals.find(g => g.key === selectedGoal) || availableGoals[0]).label;

        const zoneSecs = [
            Math.max(0, firstFinite(a.hr_zone_1_sec, 0)),
            Math.max(0, firstFinite(a.hr_zone_2_sec, 0)),
            Math.max(0, firstFinite(a.hr_zone_3_sec, 0)),
            Math.max(0, firstFinite(a.hr_zone_4_sec, 0)),
            Math.max(0, firstFinite(a.hr_zone_5_sec, 0))
        ];
        const totalZoneSec = zoneSecs.reduce((s, v) => s + v, 0);
        const hasZoneBreakdown = totalZoneSec > 0;
        let zonePcts = [0, 0, 0, 0, 0];
        let estimatedAvgZone = null;

        if (hasZoneBreakdown) {
            zonePcts = roundPercentagesLargestRemainder(zoneSecs);
        } else if (avgHr !== null && avgHr > 0) {
            if (avgHr < hrZones.z2Floor) estimatedAvgZone = 1;
            else if (avgHr < hrZones.z3Floor) estimatedAvgZone = 2;
            else if (avgHr < hrZones.z4Floor) estimatedAvgZone = 3;
            else if (avgHr < hrZones.z5Floor) estimatedAvgZone = 4;
            else estimatedAvgZone = 5;
            zonePcts[estimatedAvgZone - 1] = 100;
        }

        const zones = [1, 2, 3, 4, 5].map((z, idx) => ({
            zone: z,
            label: `Z${z}`,
            seconds: hasZoneBreakdown ? Math.round(zoneSecs[idx]) : null,
            pct: zonePcts[idx]
        }));

        const strainSummary = computeActivityStrainSummary(a, null, hrZonesProfile);

        if (isStrength) {
            const setFields = {
                sets: firstFinite(a.sets, a.total_sets),
                reps: firstFinite(a.reps, a.total_reps),
                weightKg: firstFinite(a.weight_kg),
                volumeKg: firstFinite(a.volume_kg),
                exerciseSets: Array.isArray(a.exercise_sets) && a.exercise_sets.length > 0 ? a.exercise_sets.length : null
            };
            const hasStructuredLoad = Object.values(setFields).some(v => v !== null && v > 0);
            const loadVal = setFields.volumeKg ?? setFields.weightKg;
            const loadNote = hasStructuredLoad
                ? `Set: ${setFields.sets ?? "-"} • Rep: ${setFields.reps ?? "-"} • Beban/Vol: ${loadVal !== null ? DashboardFormatters.formatNumber(loadVal, 0) : "-"} kg`
                : "Detail set/beban tidak tersedia di ekspor Garmin";

            let nextSessionTip;
            if (durSec > 0 && durSec < 1200) {
                nextSessionTip = "Durasi singkat (" + Math.round(durSec / 60) + " menit): pada sesi Strength berikutnya, tambah 1–2 set kerja utama dengan jeda istirahat 90–120 detik atau catat beban eksternal secara manual.";
            } else if (strainSummary.sessionStrain >= 10) {
                nextSessionTip = "Beban kardiovaskular sesi cukup tinggi (" + DashboardFormatters.formatNumber(strainSummary.sessionStrain, 1) + " Strain): sisipkan minimal 48 jam pemulihan sebelum latihan kekuatan berat pada kelompok otot yang sama.";
            } else {
                nextSessionTip = "Pertahankan teknik progresif pada gerakan majemuk (squat/hinge/push/pull) dan pastikan asupan protein 1,6–2,0 g/kgBB pasca latihan.";
            }

            return {
                isStrength: true,
                activityType: typeKey || "strength_training",
                availableGoals,
                selectedGoal,
                selectedGoalLabel,
                hasZoneBreakdown,
                estimatedAvgZone,
                zones,
                sessionStrain: strainSummary.sessionStrain,
                durationSec: durSec,
                avgHr,
                maxHr,
                hasStructuredLoad,
                setFields,
                loadNote,
                inTargetPct: hasZoneBreakdown ? (zonePcts[0] + zonePcts[1]) : 100,
                outTargetZones: [],
                outTargetSec: 0,
                outTargetPct: 0,
                statusLabel: "Evaluasi Kekuatan",
                statusTone: "--accent-fjord",
                outTargetSummary: loadNote,
                nextSessionTip
            };
        }

        // Cardio goal evaluation
        const targetSpecMap = {
            easy_zone2: {
                targetZones: [1, 2],
                outZones: [3, 4, 5],
                outLabel: "Zona 3–5",
                desc: "Menjaga mayoritas durasi di Zona 1–2 agar adaptasi aerobik dasar optimal tanpa akumulasi kelelahan berlebih."
            },
            tempo: {
                targetZones: [3, 4],
                outZones: [1, 2, 5],
                outLabel: "Zona 1–2 & 5",
                desc: "Menempatkan porsi inti di Zona 3–4 untuk meningkatkan ambang laktat dan efisiensi pace berkelanjutan."
            },
            interval: {
                targetZones: [4, 5],
                outZones: [3],
                outLabel: "Zona 3 (zona abu-abu)",
                desc: "Mencapai intensitas Zona 4–5 saat rep kerja dan menurunkan HR ke Zona 1–2 saat jeda pemulihan."
            },
            long_run: {
                targetZones: [1, 2, 3],
                outZones: [4, 5],
                outLabel: "Zona 4–5",
                desc: "Menjaga upaya terkendali di Zona 1–3 untuk membangun ketahanan durasi panjang tanpa overreaching."
            }
        };

        const spec = targetSpecMap[selectedGoal] || targetSpecMap.easy_zone2;
        const inTargetPct = spec.targetZones.reduce((s, z) => s + zonePcts[z - 1], 0);
        const outTargetPct = spec.outZones.reduce((s, z) => s + zonePcts[z - 1], 0);
        const outTargetSec = hasZoneBreakdown
            ? Math.round(spec.outZones.reduce((s, z) => s + zoneSecs[z - 1], 0))
            : ((estimatedAvgZone && spec.outZones.includes(estimatedAvgZone)) ? Math.round(durSec) : 0);

        let statusLabel = "Sesuai Target";
        let statusTone = "--accent-pine";
        if (hasZoneBreakdown) {
            if (outTargetPct >= 35) {
                statusLabel = "Terlalu Tinggi / Melenceng";
                statusTone = "--accent-oxblood";
            } else if (outTargetPct >= 15) {
                statusLabel = "Perlu Kontrol Zona";
                statusTone = "--accent-ochre";
            }
        } else if (estimatedAvgZone !== null && spec.outZones.includes(estimatedAvgZone)) {
            statusLabel = "Estimasi Avg HR Di Luar Target";
            statusTone = "--accent-ochre";
        } else if (!hasZoneBreakdown && estimatedAvgZone === null) {
            statusLabel = "Data HR Terbatas";
            statusTone = "--accent-fjord";
        }

        const outDurStr = outTargetSec > 0 ? DashboardFormatters.formatDuration(outTargetSec, "long") : "0 menit";
        const outTargetSummary = hasZoneBreakdown
            ? (outTargetPct > 0
                ? `Durasi di luar target (${spec.outLabel}): ${outDurStr} (${outTargetPct}%)`
                : `100% durasi berada di zona target (${selectedGoalLabel}).`)
            : (estimatedAvgZone !== null
                ? `Estimasi dari Avg HR (${Math.round(avgHr)} bpm -> Zona ${estimatedAvgZone}); rincian waktu per zona tidak tersedia di ekspor.`
                : "Data zona HR tidak tersedia untuk sesi ini.");

        let nextSessionTip;
        if (selectedGoal === "easy_zone2") {
            if (outTargetPct >= 20) {
                nextSessionTip = `Porsi ${spec.outLabel} mencapai ${outTargetPct}% (${outDurStr}). Pada sesi Easy / Zone 2 berikutnya, turunkan pace/upaya awal dan jaga HR di bawah ${hrZones.z3Floor} bpm agar tetap murni aerobik.`;
            } else {
                nextSessionTip = `Kontrol zona aerobik sudah solid (${inTargetPct}% di Zona 1–2). Pertahankan batas HR < ${hrZones.z3Floor} bpm dan tambah durasi bertahap 5–10 menit jika Recovery >= 67%.`;
            }
        } else if (selectedGoal === "tempo") {
            if ((zonePcts[2] + zonePcts[3]) < 40) {
                nextSessionTip = `Waktu di Zona 3–4 masih ${zonePcts[2] + zonePcts[3]}%. Pada sesi Tempo berikutnya, masukkan 2–3 blok 8–10 menit di kisaran ${hrZones.z3Floor}–${hrZones.z5Floor - 1} bpm setelah pemanasan 10 menit.`;
            } else {
                nextSessionTip = `Stimulus Tempo terjaga (${zonePcts[2] + zonePcts[3]}% di Zona 3–4). Pastikan sesi berikutnya berupa pemulihan ringan Zona 1–2 sebelum sesi intensitas tinggi lagi.`;
            }
        } else if (selectedGoal === "interval") {
            if ((zonePcts[3] + zonePcts[4]) < 15) {
                nextSessionTip = `Puncak Zona 4–5 baru ${zonePcts[3] + zonePcts[4]}%. Pada sesi Interval berikutnya, fokus capai HR >= ${hrZones.z4Floor} bpm pada fase kerja 1–3 menit dengan jeda jalan/jogging penuh.`;
            } else {
                nextSessionTip = `Intensitas interval tercapai (${zonePcts[3] + zonePcts[4]}% di Zona 4–5). Jaga pemulihan tidur >= 7 jam 30 menit malam ini untuk mengoptimalkan superkompensasi.`;
            }
        } else {
            if (outTargetPct >= 20) {
                nextSessionTip = `Terdapat ${outTargetPct}% durasi di Zona 4–5 (${outDurStr}) saat Long Run. Pada sesi berikutnya, perlambat 10–15 detik/km pada paruh pertama agar glikogen lebih hemat.`;
            } else {
                nextSessionTip = `Daya tahan Long Run terkontrol (${inTargetPct}% di Zona 1–3). Lanjutkan hidrasi teratur dan progresi jarak maksimal +10% per minggu.`;
            }
        }

        return {
            isStrength: false,
            activityType: typeKey || "cardio",
            availableGoals,
            selectedGoal,
            selectedGoalLabel,
            goalDesc: spec.desc,
            hasZoneBreakdown,
            estimatedAvgZone,
            zones,
            sessionStrain: strainSummary.sessionStrain,
            durationSec: durSec,
            avgHr,
            maxHr,
            hasStructuredLoad: false,
            loadNote: null,
            inTargetPct,
            outTargetZones: spec.outZones,
            outTargetSec,
            outTargetPct,
            statusLabel,
            statusTone,
            outTargetSummary,
            nextSessionTip
        };
    }

    // -------------------------------------------------------------------------
    // PILAR 5: STRAIN VS RECOVERY INSIGHTS, ACWR, STRESS MONITOR & JOURNAL IMPACT
    // -------------------------------------------------------------------------

    function computeStrainRecoveryInsights(chronologicalRows, rangeDays = 30) {
        const allRows = Array.isArray(chronologicalRows) ? chronologicalRows : [];
        const sliced = rangeDays > 0 ? allRows.slice(-rangeDays) : allRows;

        const pairs = [];
        for (let i = 0; i < sliced.length - 1; i++) {
            const cur = sliced[i];
            const next = sliced[i + 1];
            if (!cur || !next) continue;
            if (cur.calendar_date && next.calendar_date) {
                const diff = diffCalendarDays(cur.calendar_date, next.calendar_date);
                if (diff !== 1) continue;
            }
            const strainVal = firstFinite(cur.dayStrain);
            const nextRecVal = firstFinite(next.recoveryScore, next.score);
            if (strainVal !== null && nextRecVal !== null) {
                pairs.push({
                    strainDate: cur.calendar_date || null,
                    recoveryDate: next.calendar_date || null,
                    strain: strainVal,
                    nextRecovery: nextRecVal
                });
            }
        }

        const pearsonR = pairs.length >= 3
            ? round2(pearsonCorrelation(pairs.map(p => p.strain), pairs.map(p => p.nextRecovery)))
            : 0.0;

        // ACWR computed on full chronological strain series up to effective latest day
        const validStrainDays = allRows.filter(r => r && firstFinite(r.dayStrain) !== null && (r.hasTelemetry !== false));
        const nDays = validStrainDays.length;

        let acwr = null;
        let acwrStatus = "calibrating";
        let acwrLabel = `Kalibrasi Kronis (${nDays}/14 hari)`;
        let acwrColorToken = "--accent-fjord";
        let isPartialChronic = false;
        let acuteMean = null;
        let chronicMean = null;

        if (nDays >= 14) {
            const acuteWindow = validStrainDays.slice(-7).map(r => Number(r.dayStrain));
            const chronicWindow = validStrainDays.slice(-28).map(r => Number(r.dayStrain));
            acuteMean = round2(mean(acuteWindow));
            chronicMean = round2(mean(chronicWindow));
            acwr = round2(acuteMean / Math.max(1.0, chronicMean));
            isPartialChronic = nDays < 28;

            if (acwr < 0.80) {
                acwrStatus = "undertraining";
                acwrLabel = "Undertraining / Tapering";
                acwrColorToken = "--accent-fjord";
            } else if (acwr <= 1.30) {
                acwrStatus = "sweet_spot";
                acwrLabel = "Sweet Spot Adaptasi";
                acwrColorToken = "--accent-pine";
            } else if (acwr <= 1.50) {
                acwrStatus = "warning";
                acwrLabel = "Beban Meningkat (Waspada)";
                acwrColorToken = "--accent-ochre";
            } else {
                acwrStatus = "risk";
                acwrLabel = "Zona Risiko Overreaching";
                acwrColorToken = "--accent-oxblood";
            }
        }

        return {
            pairs,
            pearsonR,
            acwr,
            acuteMean,
            chronicMean,
            acwrStatus,
            acwrLabel,
            acwrColorToken,
            isPartialChronic,
            dayCount: nDays
        };
    }

    function computeStressMonitor(day, history = []) {
        const safeDay = (day && typeof day === "object") ? day : {};
        const restSec = firstFinite(safeDay.rest_stress_duration_sec);
        const lowSec = firstFinite(safeDay.low_stress_duration_sec);
        const medSec = firstFinite(safeDay.medium_stress_duration_sec);
        const highSec = firstFinite(safeDay.high_stress_duration_sec);
        const actSec = firstFinite(safeDay.activity_stress_duration_sec);

        const hasSegmented = [restSec, lowSec, medSec, highSec, actSec].some(v => v !== null);
        if (hasSegmented) {
            const rest = Math.max(0, restSec || 0);
            const low = Math.max(0, lowSec || 0);
            const medium = Math.max(0, medSec || 0);
            const high = Math.max(0, highSec || 0);
            const activity = Math.max(0, actSec || 0);

            const passiveTotal = Math.max(1, rest + low + medium + high);
            const totalMeasured = Math.max(1, rest + low + medium + high + activity);
            const passiveHighRatioPct = round1(((medium + high) / passiveTotal) * 100);

            const segments = [
                { key: "rest", label: "Rest (<26)", seconds: rest, minutes: Math.round(rest / 60), pctTotal: round1((rest / totalMeasured) * 100), colorToken: "--accent-pine", hex: "#135e42" },
                { key: "low", label: "Low (26-50)", seconds: low, minutes: Math.round(low / 60), pctTotal: round1((low / totalMeasured) * 100), colorToken: "--accent-fjord", hex: "#1a5470" },
                { key: "medium", label: "Medium (51-75)", seconds: medium, minutes: Math.round(medium / 60), pctTotal: round1((medium / totalMeasured) * 100), colorToken: "--accent-ochre", hex: "#854b07" },
                { key: "high", label: "High (>75)", seconds: high, minutes: Math.round(high / 60), pctTotal: round1((high / totalMeasured) * 100), colorToken: "--accent-oxblood", hex: "#a61f31" },
                { key: "activity", label: "Activity Stress", seconds: activity, minutes: Math.round(activity / 60), pctTotal: round1((activity / totalMeasured) * 100), colorToken: "--accent-terracotta", hex: "#9e3b18" }
            ];

            let category = "rest";
            let categoryLabel = "Stres Pasif Rendah";
            let colorToken = "--accent-pine";
            if (passiveHighRatioPct >= 35) {
                category = "high";
                categoryLabel = "Stres Pasif Tinggi";
                colorToken = "--accent-oxblood";
            } else if (passiveHighRatioPct >= 18) {
                category = "moderate";
                categoryLabel = "Stres Pasif Moderat";
                colorToken = "--accent-ochre";
            }

            return {
                mode: "segmented",
                calendar_date: safeDay.calendar_date || null,
                segments,
                passiveTotalSec: rest + low + medium + high,
                totalMeasuredSec: rest + low + medium + high + activity,
                passiveHighRatioPct,
                avgStress: firstFinite(safeDay.avg_stress),
                maxStress: firstFinite(safeDay.max_stress),
                category,
                categoryLabel,
                colorToken
            };
        }

        // Jalur B fallback (avg_stress / max_stress)
        const avgStress = firstFinite(safeDay.avg_stress);
        const maxStress = firstFinite(safeDay.max_stress);
        let category = "unknown";
        let categoryLabel = "Belum Ada Data Stres";
        let colorToken = "--text-muted";

        if (avgStress !== null) {
            if (avgStress < 25) {
                category = "rest";
                categoryLabel = "Rest (<25)";
                colorToken = "--accent-pine";
            } else if (avgStress <= 50) {
                category = "moderate";
                categoryLabel = "Moderat (25-50)";
                colorToken = "--accent-ochre";
            } else {
                category = "high";
                categoryLabel = "Tinggi (>50)";
                colorToken = "--accent-oxblood";
            }
        }

        const safeHist = Array.isArray(history) ? history : [];
        const recentStress = safeHist
            .slice(0, 14)
            .map(d => ({
                calendar_date: d ? d.calendar_date : null,
                avg_stress: d ? firstFinite(d.avg_stress) : null,
                max_stress: d ? firstFinite(d.max_stress) : null
            }))
            .reverse();

        return {
            mode: "summary",
            calendar_date: safeDay.calendar_date || null,
            segments: [],
            passiveHighRatioPct: null,
            avgStress,
            maxStress,
            category,
            categoryLabel,
            colorToken,
            recentTrend: recentStress
        };
    }

    // -------------------------------------------------------------------------
    // DAILY JOURNAL STORAGE, VALIDATION, EXPORT/IMPORT & HABIT IMPACT
    // -------------------------------------------------------------------------

    function isValidDateKey(dateStr) {
        return typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
    }

    function normalizeJournalEntry(raw) {
        if (!raw || typeof raw !== "object") return null;

        let energyRating = null;
        if (raw.energy_rating !== null && raw.energy_rating !== undefined && raw.energy_rating !== "") {
            const parsed = Number(raw.energy_rating);
            if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 5) {
                energyRating = parsed;
            } else if (Number.isFinite(parsed)) {
                const rounded = Math.round(parsed);
                if (rounded >= 1 && rounded <= 5) energyRating = rounded;
            }
        }

        const noteStr = typeof raw.note === "string" ? raw.note.trim().slice(0, 500) : "";

        const rawTags = Array.isArray(raw.tags) ? raw.tags : [];
        const rawCustomTags = Array.isArray(raw.custom_tags) ? raw.custom_tags : [];

        const seen = new Set();
        const tags = [];
        const customTags = [];

        for (let i = 0; i < rawTags.length; i++) {
            if (tags.length + customTags.length >= 30) break;
            const t = typeof rawTags[i] === "string" ? rawTags[i].trim().slice(0, 64) : "";
            if (t && !seen.has(t)) {
                seen.add(t);
                tags.push(t);
            }
        }
        for (let i = 0; i < rawCustomTags.length; i++) {
            if (tags.length + customTags.length >= 30) break;
            const ct = typeof rawCustomTags[i] === "string" ? rawCustomTags[i].trim().slice(0, 64) : "";
            if (ct && !seen.has(ct)) {
                seen.add(ct);
                customTags.push(ct);
            }
        }

        return {
            tags,
            custom_tags: customTags,
            energy_rating: energyRating,
            note: noteStr
        };
    }

    function createEmptyJournalStore() {
        return {
            version: 1,
            updated_at: null,
            entries: {}
        };
    }

    function validateJournalPayload(payload) {
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
            return { valid: false, error: "Payload jurnal harus berupa objek JSON." };
        }
        if (payload.version !== undefined && Number(payload.version) !== 1) {
            return { valid: false, error: "Versi skema jurnal tidak didukung." };
        }
        const entriesObj = payload.entries;
        if (!entriesObj || typeof entriesObj !== "object" || Array.isArray(entriesObj)) {
            return { valid: false, error: "Field 'entries' harus berupa peta tanggal YYYY-MM-DD." };
        }

        const sanitizedEntries = {};
        const keys = Object.keys(entriesObj);
        for (let i = 0; i < keys.length; i++) {
            const dt = keys[i];
            if (!isValidDateKey(dt)) continue;
            const norm = normalizeJournalEntry(entriesObj[dt]);
            if (norm) {
                sanitizedEntries[dt] = norm;
            }
        }

        return {
            valid: true,
            store: {
                version: 1,
                updated_at: typeof payload.updated_at === "string" ? payload.updated_at : new Date().toISOString(),
                entries: sanitizedEntries
            }
        };
    }

    function readJournalStore() {
        try {
            if (typeof localStorage === "undefined") return createEmptyJournalStore();
            const raw = localStorage.getItem(JOURNAL_STORAGE_KEY);
            if (!raw) return createEmptyJournalStore();
            const parsed = JSON.parse(raw);
            const checked = validateJournalPayload(parsed);
            return checked.valid ? checked.store : createEmptyJournalStore();
        } catch (e) {
            return createEmptyJournalStore();
        }
    }

    function writeJournalStore(store) {
        const checked = validateJournalPayload(store);
        if (!checked.valid) return false;
        checked.store.updated_at = new Date().toISOString();
        try {
            if (typeof localStorage === "undefined") return false;
            localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(checked.store));
            return true;
        } catch (e) {
            return false;
        }
    }

    function upsertJournalEntry(dateStr, entryData) {
        if (!isValidDateKey(dateStr)) {
            return { ok: false, error: "Format tanggal harus YYYY-MM-DD.", store: readJournalStore() };
        }
        const norm = normalizeJournalEntry(entryData);
        if (!norm) {
            return { ok: false, error: "Entri jurnal tidak valid.", store: readJournalStore() };
        }
        const store = readJournalStore();
        store.entries[dateStr] = norm;
        store.updated_at = new Date().toISOString();
        const saved = writeJournalStore(store);
        return { ok: true, persisted: saved, entry: norm, store };
    }

    function deleteJournalEntry(dateStr) {
        const store = readJournalStore();
        if (store.entries && Object.prototype.hasOwnProperty.call(store.entries, dateStr)) {
            delete store.entries[dateStr];
            store.updated_at = new Date().toISOString();
            writeJournalStore(store);
        }
        return store;
    }

    function exportJournalPayload(storeOverride = null) {
        const store = storeOverride ? (validateJournalPayload(storeOverride).store || createEmptyJournalStore()) : readJournalStore();
        return {
            version: 1,
            updated_at: store.updated_at || new Date().toISOString(),
            entries: store.entries || {}
        };
    }

    function importJournalPayload(jsonInput, options = {}) {
        const mode = options.mode === "replace" ? "replace" : "merge";
        const persist = options.persist !== false;

        let parsed = jsonInput;
        if (typeof jsonInput === "string") {
            try {
                parsed = JSON.parse(jsonInput);
            } catch (e) {
                return { ok: false, error: "JSON tidak dapat diparsing." };
            }
        }
        const checked = validateJournalPayload(parsed);
        if (!checked.valid) {
            return { ok: false, error: checked.error };
        }

        const current = mode === "replace" ? createEmptyJournalStore() : readJournalStore();
        const mergedEntries = { ...(current.entries || {}), ...(checked.store.entries || {}) };
        const nextStore = {
            version: 1,
            updated_at: new Date().toISOString(),
            entries: mergedEntries
        };
        if (persist) {
            writeJournalStore(nextStore);
        }
        return {
            ok: true,
            importedCount: Object.keys(checked.store.entries).length,
            totalCount: Object.keys(mergedEntries).length,
            store: nextStore
        };
    }

    function computeJournalHabitImpacts(dailyHistory, recoveryByDate = {}, journalInput = null) {
        const rawEntries = (journalInput && typeof journalInput === "object" && journalInput.entries && typeof journalInput.entries === "object")
            ? journalInput.entries
            : ((journalInput && typeof journalInput === "object" && !Array.isArray(journalInput)) ? journalInput : readJournalStore().entries);

        const dayByDate = Object.create(null);
        const chrono = sortChronological(dailyHistory);
        for (let i = 0; i < chrono.length; i++) {
            if (chrono[i] && chrono[i].calendar_date) {
                dayByDate[chrono[i].calendar_date] = chrono[i];
            }
        }

        // Only inspect dates where a journal entry genuinely exists
        const journalDates = Object.keys(rawEntries || {}).filter(dt => isValidDateKey(dt) && rawEntries[dt] && typeof rawEntries[dt] === "object").sort();
        const presetLabelMap = Object.create(null);
        for (let i = 0; i < JOURNAL_PRESET_TAGS.length; i++) {
            presetLabelMap[JOURNAL_PRESET_TAGS[i].id] = JOURNAL_PRESET_TAGS[i].label;
        }

        // Collect all tags present in journaled entries + preset tags
        const tagSet = new Set(JOURNAL_PRESET_TAGS.map(t => t.id));
        const entryTagSets = Object.create(null);
        for (let i = 0; i < journalDates.length; i++) {
            const dt = journalDates[i];
            const norm = normalizeJournalEntry(rawEntries[dt]);
            if (!norm) continue;
            const combined = new Set([...norm.tags, ...norm.custom_tags]);
            entryTagSets[dt] = combined;
            combined.forEach(t => tagSet.add(t));
        }

        const getNextDateStr = (dateStr) => {
            const ms = parseYMDToUTCMs(dateStr);
            if (ms === null) return null;
            return new Date(ms + 86400000).toISOString().slice(0, 10);
        };

        const impacts = [];
        tagSet.forEach(tag => {
            const withRec = [];
            const withoutRec = [];
            const withSleep = [];
            const withoutSleep = [];

            for (let i = 0; i < journalDates.length; i++) {
                const dt = journalDates[i];
                const tagsForDay = entryTagSets[dt];
                if (!tagsForDay) continue;
                const nextDt = getNextDateStr(dt);
                if (!nextDt) continue;

                const hasTag = tagsForDay.has(tag);
                const recObj = recoveryByDate[nextDt];
                const nextRec = recObj ? firstFinite(recObj.score) : null;
                if (nextRec !== null) {
                    if (hasTag) withRec.push(nextRec);
                    else withoutRec.push(nextRec);
                }

                const nextDay = dayByDate[nextDt];
                const nextSleep = nextDay ? firstFinite(nextDay.sleep_score) : null;
                if (nextSleep !== null) {
                    if (hasTag) withSleep.push(nextSleep);
                    else withoutSleep.push(nextSleep);
                }
            }

            const nWith = withRec.length;
            const nWithout = withoutRec.length;
            const eligibleRecovery = nWith >= 5 && nWithout >= 5;
            const deltaRecovery = eligibleRecovery
                ? round1(mean(withRec) - mean(withoutRec))
                : null;

            const nWithSleep = withSleep.length;
            const nWithoutSleep = withoutSleep.length;
            const eligibleSleep = nWithSleep >= 5 && nWithoutSleep >= 5;
            const deltaSleep = eligibleSleep
                ? round1(mean(withSleep) - mean(withoutSleep))
                : null;

            const isPreset = Object.prototype.hasOwnProperty.call(presetLabelMap, tag);
            const totalUses = journalDates.filter(dt => entryTagSets[dt] && entryTagSets[dt].has(tag)).length;
            if (totalUses === 0 && !isPreset) return;

            impacts.push({
                tag,
                label: isPreset ? presetLabelMap[tag] : tag,
                isPreset,
                totalUses,
                nWith,
                nWithout,
                eligible: eligibleRecovery,
                deltaRecovery,
                meanWithRecovery: nWith > 0 ? round1(mean(withRec)) : null,
                meanWithoutRecovery: nWithout > 0 ? round1(mean(withoutRec)) : null,
                nWithSleep,
                nWithoutSleep,
                eligibleSleep,
                deltaSleep,
                progressText: `WITH: ${nWith}/5 • WITHOUT: ${nWithout}/5 hari berjurnal`
            });
        });

        impacts.sort((a, b) => {
            if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
            if (a.eligible && b.eligible) {
                return Math.abs(b.deltaRecovery || 0) - Math.abs(a.deltaRecovery || 0);
            }
            return b.totalUses - a.totalUses;
        });

        return {
            impacts,
            eligibleCount: impacts.filter(x => x.eligible).length,
            totalTags: impacts.length,
            journaledDatesCount: journalDates.length
        };
    }

    // -------------------------------------------------------------------------
    // UNIFIED 5-PILLAR ORCHESTRATOR
    // -------------------------------------------------------------------------

    function analyzeAll(data, journalInput = null, options = {}) {
        const safeData = (data && typeof data === "object") ? data : {};
        const dailyHistory = Array.isArray(safeData.daily_history) ? safeData.daily_history : [];
        const activities = Array.isArray(safeData.activities) ? safeData.activities : [];
        const hrZonesProfile = safeData.hr_zones_profile || options.hrZonesProfile || null;
        const rangeDays = firstFinite(options.rangeDays, 30);

        // 1. Pilar 2 (Strain & AZM — independent of Recovery)
        const strainAzm = computeStrainAndAzmHistory(dailyHistory, activities, hrZonesProfile);

        // 2. Pilar 3 (Sleep Coaching — uses Day_Strain_{t-1} and Day_Strain_t)
        const sleepCoaching = computeSleepCoaching(dailyHistory, strainAzm.byDate);

        // 3. Pilar 1 (Recovery — uses Sleep_Perf_Pct_t from Pilar 3)
        const recovery = computeRecoveryHistory(dailyHistory, {
            sleepCoachingByDate: sleepCoaching.byDate,
            recoveryMode: options.recoveryMode === "whoop_pure" ? "whoop_pure" : "hybrid"
        });

        // Attach Optimal Strain Target Range to each Strain row using Recovery_t (null when Recovery_t is null)
        for (let i = 0; i < strainAzm.chronological.length; i++) {
            const row = strainAzm.chronological[i];
            const recObj = row.calendar_date ? recovery.byDate[row.calendar_date] : null;
            row.optimalRange = (recObj && recObj.score !== null && recObj.score !== undefined)
                ? computeOptimalStrainRange(recObj.score, row.dayStrain)
                : null;
        }

        // 4. Pilar 4 (Health Monitor Baselines)
        const healthMonitor = computeHealthMonitorBaselines(dailyHistory);

        // 5. Pilar 5 (Strain vs Recovery Insights, ACWR, Stress Monitor, Journal Habit Impacts)
        const chronoDaily = sortChronological(dailyHistory);
        const combinedChrono = chronoDaily.map(day => {
            const dt = day.calendar_date || null;
            const strainObj = dt ? strainAzm.byDate[dt] : null;
            const recObj = dt ? recovery.byDate[dt] : null;
            return {
                calendar_date: dt,
                dayStrain: strainObj ? strainObj.dayStrain : null,
                recoveryScore: recObj ? recObj.score : null,
                hasTelemetry: hasAnyTelemetry(day)
            };
        });
        const insights = computeStrainRecoveryInsights(combinedChrono, rangeDays);

        const effectiveLatestIdx = findEffectiveLatestIndex(chronoDaily);
        const latestTelemetryDay = effectiveLatestIdx >= 0 ? chronoDaily[effectiveLatestIdx] : (dailyHistory[0] || {});
        const stressMonitor = computeStressMonitor(latestTelemetryDay, dailyHistory);
        const journalImpacts = computeJournalHabitImpacts(dailyHistory, recovery.byDate, journalInput);

        return {
            latestDate: latestTelemetryDay ? (latestTelemetryDay.calendar_date || null) : null,
            recovery,
            strainAzm,
            sleepCoaching,
            healthMonitor,
            insights,
            stressMonitor,
            journalImpacts
        };
    }

    // -------------------------------------------------------------------------
    // SINGLE SOURCE OF TRUTH SELECTORS (P0-4 & P0-5)
    // -------------------------------------------------------------------------

    function formatShortDateRange(startStr, endStr) {
        if (!startStr || !endStr) return "--";
        const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
        const fmtPart = (s, withYear) => {
            const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (!m) return s;
            const mon = months[parseInt(m[2], 10) - 1] || m[2];
            const day = parseInt(m[3], 10);
            return withYear ? `${day} ${mon} ${m[1]}` : `${day} ${mon}`;
        };
        const y1 = String(startStr).slice(0, 4);
        const y2 = String(endStr).slice(0, 4);
        return `${fmtPart(startStr, y1 !== y2)} – ${fmtPart(endStr, true)}`;
    }

    function computeStepGoalStreak(history, customTarget = null, anchorDate = null) {
        const chrono = sortChronological(history);
        if (chrono.length === 0) {
            return { current: 0, longest: 0, anchorDate: anchorDate || null, mode: customTarget !== null ? "custom" : "daily_goal" };
        }
        const desc = [...chrono].reverse();
        const hasCustom = customTarget !== null && customTarget !== undefined && Number.isFinite(Number(customTarget));
        const targetNum = hasCustom ? Number(customTarget) : null;

        const isHit = (d) => {
            if (!d || typeof d !== "object") return false;
            const steps = firstFinite(d.total_steps);
            if (steps === null) return false;
            if (hasCustom) return steps >= targetNum;
            const goal = firstFinite(d.step_goal);
            return goal !== null && goal > 0 && steps >= goal;
        };

        let anchorIdx = 0;
        if (anchorDate) {
            const foundIdx = desc.findIndex(d => d && d.calendar_date === anchorDate);
            if (foundIdx === -1) {
                anchorIdx = -1;
            } else {
                anchorIdx = foundIdx;
            }
        }

        // Strict anchor: do NOT skip failed anchorDate
        let current = 0;
        if (anchorIdx >= 0 && isHit(desc[anchorIdx])) {
            for (let i = anchorIdx; i < desc.length; i++) {
                if (isHit(desc[i])) current++;
                else break;
            }
        }

        let longest = 0;
        let run = 0;
        for (let i = 0; i < chrono.length; i++) {
            if (isHit(chrono[i])) {
                run++;
                if (run > longest) longest = run;
            } else {
                run = 0;
            }
        }

        return {
            current,
            longest,
            anchorDate: anchorIdx >= 0 ? (desc[anchorIdx].calendar_date || anchorDate || null) : (anchorDate || null),
            mode: hasCustom ? "custom" : "daily_goal"
        };
    }

    function getPerformanceTargets(data = null) {
        const perf = (data && data.performance_metrics && typeof data.performance_metrics === "object")
            ? data.performance_metrics
            : {};
        const fageDetails = (perf.details && perf.details.fitness_age) ? perf.details.fitness_age : {};
        const comp = fageDetails.components || {};
        const vigMinTarget = firstFinite(comp.vigorousMinutesAvg && comp.vigorousMinutesAvg.targetValue, 75);
        const vigDaysTarget = firstFinite(comp.vigorousDaysAvg && comp.vigorousDaysAvg.targetValue, 3);
        const pred5kSec = firstFinite(perf.predicted_time_5k_sec);
        const fiveKLabel = (pred5kSec !== null && pred5kSec <= 1500) ? "Sub-24 menit" : "Sub-25 menit";
        return {
            fiveKLabel,
            tenKLabel: "Sub-55 menit",
            vigorousMinutesTarget: Math.round(vigMinTarget),
            vigorousDaysTarget: Math.round(vigDaysTarget),
            sleepHoursTarget: 7.5
        };
    }

    function getMetricsForDate(dateStr = null, data = null, analyticsResult = null) {
        const safeData = (data && typeof data === "object") ? data : {};
        const history = Array.isArray(safeData.daily_history) ? safeData.daily_history : [];
        const activities = Array.isArray(safeData.activities) ? safeData.activities : [];

        let targetDate = (typeof dateStr === "string" && dateStr.length >= 10) ? dateStr.slice(0, 10) : null;
        let day = null;
        if (targetDate) {
            day = history.find(d => d && d.calendar_date === targetDate) || null;
        } else {
            const chrono = sortChronological(history);
            const idx = findEffectiveLatestIndex(chrono);
            day = idx >= 0 ? chrono[idx] : (history[0] || null);
            targetDate = day && day.calendar_date ? day.calendar_date : null;
        }

        const hasBbWakeProp = day ? Object.prototype.hasOwnProperty.call(day, "bb_wake") : false;
        const bodyBatteryWake = day
            ? (hasBbWakeProp ? firstFinite(day.bb_wake) : firstFinite(day.body_battery_max, day.body_battery_latest))
            : null;
        const actualSleepSec = getActualSleepSec(day);
        const sessionSleepSec = getSessionSleepSec(day);
        const sleepEfficiency = computeSleepEfficiency(day);

        const rec = (analyticsResult && analyticsResult.recovery && targetDate && analyticsResult.recovery.byDate)
            ? (analyticsResult.recovery.byDate[targetDate] || null)
            : null;
        const strain = (analyticsResult && analyticsResult.strainAzm && targetDate && analyticsResult.strainAzm.byDate)
            ? (analyticsResult.strainAzm.byDate[targetDate] || null)
            : null;
        const sleepCoaching = (analyticsResult && analyticsResult.sleepCoaching && targetDate && analyticsResult.sleepCoaching.byDate)
            ? (analyticsResult.sleepCoaching.byDate[targetDate] || null)
            : null;
        const healthMonitor = (analyticsResult && analyticsResult.healthMonitor && targetDate && analyticsResult.healthMonitor.byDate)
            ? (analyticsResult.healthMonitor.byDate[targetDate] || null)
            : null;

        const dayActs = targetDate
            ? activities.filter(a => getActivityDate(a) === targetDate)
            : [];

        const steps = day ? firstFinite(day.total_steps) : null;
        const stepGoal = day ? firstFinite(day.step_goal) : null;
        const stepPct = (steps !== null && stepGoal !== null && stepGoal > 0)
            ? Math.min(Math.round((steps / stepGoal) * 100), 100)
            : null;

        return {
            dateStr: targetDate,
            found: Boolean(day),
            day,
            steps,
            stepGoal,
            stepPct,
            bodyBatteryLatest: day ? firstFinite(day.body_battery_latest) : null,
            bodyBatteryMax: day ? firstFinite(day.body_battery_max) : null,
            bodyBatteryWake,
            stressDailyAvg: day ? firstFinite(day.avg_stress) : null,
            stressSleepAvg: day ? firstFinite(day.avg_sleep_stress) : null,
            rhr: day ? firstFinite(day.resting_hr) : null,
            hrvOvernight: day ? firstFinite(day.hrv_overnight) : null,
            hrvStatus: day ? (day.hrv_status || null) : null,
            spo2Daily: day ? firstFinite(day.avg_spo2) : null,
            spo2Sleep: day ? firstFinite(day.sleep_spo2) : null,
            respirationDaily: day ? firstFinite(day.avg_respiration) : null,
            respirationSleep: day ? firstFinite(day.sleep_respiration) : null,
            sleepScore: day ? firstFinite(day.sleep_score) : null,
            sleepQualityQualifier: day ? (day.sleep_quality_qualifier || null) : null,
            actualSleepSec,
            actualSleepHours: actualSleepSec !== null ? actualSleepSec / 3600 : null,
            sessionSleepSec,
            sleepEfficiency,
            recovery: rec,
            strain,
            sleepCoaching,
            healthMonitor,
            activities: dayActs
        };
    }

    function getRollingMetrics(days = 30, endDateStr = null, data = null) {
        const safeData = (data && typeof data === "object") ? data : {};
        const history = Array.isArray(safeData.daily_history) ? safeData.daily_history : [];
        const activities = Array.isArray(safeData.activities) ? safeData.activities : [];
        const perf = safeData.performance_metrics || {};
        const fageDetails = (perf.details && perf.details.fitness_age) ? perf.details.fitness_age : {};
        const comp = fageDetails.components || {};
        const targets = getPerformanceTargets(safeData);

        const chrono = sortChronological(history);
        let endIdx = chrono.length - 1;
        if (endDateStr) {
            const idx = chrono.findIndex(d => d && d.calendar_date === endDateStr);
            if (idx >= 0) endIdx = idx;
        } else {
            const effIdx = findEffectiveLatestIndex(chrono);
            if (effIdx >= 0) endIdx = effIdx;
        }

        const winDays = Math.max(1, Number(days) || 30);
        const startIdx = Math.max(0, endIdx - winDays + 1);
        const sliceChrono = endIdx >= 0 ? chrono.slice(startIdx, endIdx + 1) : [];
        const slice90Start = Math.max(0, endIdx - 89);
        const slice90 = endIdx >= 0 ? chrono.slice(slice90Start, endIdx + 1) : [];

        const startDate = sliceChrono.length > 0 ? sliceChrono[0].calendar_date : null;
        const endDate = sliceChrono.length > 0 ? sliceChrono[sliceChrono.length - 1].calendar_date : null;
        const dateRangeLabel = (startDate && endDate) ? formatShortDateRange(startDate, endDate) : "--";

        let sumSleepSec = 0;
        let sleepCount = 0;
        let sumSleepScore = 0;
        let sleepScoreCount = 0;
        let sumStress = 0;
        let stressCount = 0;
        let sumRhr = 0;
        let rhrCount = 0;

        const corrPairs = [];
        sliceChrono.forEach(d => {
            if (!d) return;
            const actualSec = getActualSleepSec(d);
            if (actualSec !== null && actualSec > 0) {
                sumSleepSec += actualSec;
                sleepCount++;
            }
            const sc = firstFinite(d.sleep_score);
            if (sc !== null) {
                sumSleepScore += sc;
                sleepScoreCount++;
            }
            const st = firstFinite(d.avg_stress);
            if (st !== null && st > 0) {
                sumStress += st;
                stressCount++;
            }
            const rhr = firstFinite(d.resting_hr);
            if (rhr !== null && rhr > 0) {
                sumRhr += rhr;
                rhrCount++;
            }
            const bbMax = firstFinite(d.body_battery_max);
            if (sc !== null && bbMax !== null && actualSec !== null && actualSec > 0) {
                corrPairs.push({
                    date: d.calendar_date,
                    sleepScore: sc,
                    actualHours: actualSec / 3600,
                    bbMax,
                    rhr: (rhr !== null && rhr > 0) ? rhr : null
                });
            }
        });

        let minSteps = null;
        let maxSteps = null;
        let maxStepsDate = null;
        slice90.forEach(d => {
            const s = d ? firstFinite(d.total_steps) : null;
            if (s !== null && s > 0) {
                if (minSteps === null || s < minSteps) minSteps = s;
                if (maxSteps === null || s > maxSteps) {
                    maxSteps = s;
                    maxStepsDate = d.calendar_date || null;
                }
            }
        });

        const stepGoalStreak = computeStepGoalStreak(slice90, null, endDate);

        // Sleep vs BB OLS slope & buckets
        let slopePerHour = null;
        let pearsonScoreR = null;
        let pearsonDurR = null;
        if (corrPairs.length >= 3) {
            const xs = corrPairs.map(p => p.actualHours);
            const ys = corrPairs.map(p => p.bbMax);
            const scores = corrPairs.map(p => p.sleepScore);
            pearsonScoreR = pearsonCorrelation(scores, ys);
            pearsonDurR = pearsonCorrelation(xs, ys);
            const mx = mean(xs);
            const my = mean(ys);
            let cov = 0, varX = 0;
            for (let i = 0; i < xs.length; i++) {
                const dx = xs[i] - mx;
                cov += dx * (ys[i] - my);
                varX += dx * dx;
            }
            slopePerHour = varX > 0 ? (cov / varX) : 0;
        }

        const runActs = activities.filter(a => a && a.activity_type === "running");
        const runDists = runActs.map(a => Number(a.distance_m) || 0).filter(v => v > 0);
        const runHrs = runActs.map(a => Number(a.avg_hr) || 0).filter(v => v > 0);

        const vigMinVal = firstFinite(comp.vigorousMinutesAvg && comp.vigorousMinutesAvg.value);
        const vigDaysVal = firstFinite(comp.vigorousDaysAvg && comp.vigorousDaysAvg.value);

        return {
            windowDays: winDays,
            startDate,
            endDate,
            dateRangeLabel,
            avgActualSleepHours: sleepCount > 0 ? (sumSleepSec / sleepCount / 3600) : null,
            avgSleepScore: sleepScoreCount > 0 ? Math.round(sumSleepScore / sleepScoreCount) : null,
            avgStress: stressCount > 0 ? Math.round(sumStress / stressCount) : null,
            avgRhr: rhrCount > 0 ? Math.round(sumRhr / rhrCount) : null,
            minSteps: minSteps !== null ? Math.round(minSteps) : null,
            maxSteps: maxSteps !== null ? Math.round(maxSteps) : null,
            maxStepsDate,
            stepGoalStreak,
            vigorousMinutesAvg: vigMinVal !== null ? Math.round(vigMinVal) : null,
            vigorousMinutesTarget: targets.vigorousMinutesTarget,
            vigorousDaysAvg: vigDaysVal !== null ? Number(vigDaysVal.toFixed(1)) : null,
            vigorousDaysTarget: targets.vigorousDaysTarget,
            vo2MaxRun: firstFinite(perf.vo2_max_run),
            fitnessAge: firstFinite(perf.fitness_age),
            achievableFitnessAge: firstFinite(perf.achievable_fitness_age, fageDetails.achievableFitnessAge),
            chronologicalAge: firstFinite(perf.chronological_age, fageDetails.chronologicalAge),
            longestRunKm: runDists.length > 0 ? (Math.max(...runDists) / 1000) : null,
            avgRunHr: runHrs.length > 0 ? Math.round(mean(runHrs)) : null,
            raceTargets: targets,
            sleepBbCorrelation: {
                n: corrPairs.length,
                pearsonScoreR,
                pearsonDurR,
                slopePerHour
            }
        };
    }

    return Object.freeze({
        JOURNAL_STORAGE_KEY,
        JOURNAL_PRESET_TAGS,
        DEFAULT_HR_ZONES,
        HEALTH_MONITOR_SPECS,
        clamp,
        firstFinite,
        round1,
        round2,
        mean,
        safeStd,
        parseYMDToUTCMs,
        diffCalendarDays,
        sortChronological,
        getCircularMinutes,
        circularMeanMin,
        shortestCircularDiff,
        pearsonCorrelation,
        getRecoveryZone,
        computeRecoveryForDay,
        computeRecoveryHistory,
        resolveHrZonesProfile,
        computeActivitySessionStrain,
        scaleLoadToStrain,
        computeActivityStrainSummary,
        computeStrainWorkoutCoach,
        computeSleepPlanner,
        computePerformanceAssessment,
        computeDayStrain,
        computeOptimalStrainRange,
        computeActiveZoneMinutes,
        computeStrainAndAzmHistory,
        hasValidSleepDuration,
        getActualSleepSec,
        getSessionSleepSec,
        computeSleepEfficiency,
        getSleepPerfCategory,
        computeSleepCoaching,
        computeHealthMonitorBaselines,
        extractHealthMetricProvenance,
        evaluateActivityAgainstGoal,
        computeStrainRecoveryInsights,
        computeStressMonitor,
        computeStepGoalStreak,
        getPerformanceTargets,
        getMetricsForDate,
        getRollingMetrics,
        isValidDateKey,
        normalizeJournalEntry,
        validateJournalPayload,
        readJournalStore,
        writeJournalStore,
        upsertJournalEntry,
        deleteJournalEntry,
        exportJournalPayload,
        importJournalPayload,
        computeJournalHabitImpacts,
        analyzeAll,
        DashboardFormatters,
        getScoreTone,
        roundPercentagesLargestRemainder
    });
})();

if (typeof window !== "undefined") {
    window.GarminAnalyticsEngine = GarminAnalyticsEngine;
}
if (typeof module !== "undefined" && module.exports) {
    module.exports = GarminAnalyticsEngine;
}
