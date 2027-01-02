/**
 * Garmin Health & Performance Analytics Dashboard Application Logic
 * Consolidated single-file modular architecture:
 *   1. AppFormatters
 *   2. AppState
 *   3. AppCharts
 *   4. GarminAnalyticsEngine
 *   5. AppRenderers
 *   6. AppEvents
 */

// =============================================================================
// 1. APP FORMATTERS (Canonical id-ID Formatting, Dates, Paces & Escaping)
// =============================================================================
const AppFormatters = (() => {
    const ID_MONTHS_SHORT = Object.freeze([
        "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
        "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
    ]);

    const INT_FORMATTER = typeof Intl !== "undefined"
        ? new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 })
        : null;

    const DECIMAL_FORMATTERS = new Map();

    function getDecimalFormatter(decimals) {
        const d = Math.max(0, Math.min(4, Number(decimals) || 0));
        if (!DECIMAL_FORMATTERS.has(d) && typeof Intl !== "undefined") {
            DECIMAL_FORMATTERS.set(
                d,
                new Intl.NumberFormat("id-ID", {
                    minimumFractionDigits: d,
                    maximumFractionDigits: d
                })
            );
        }
        return DECIMAL_FORMATTERS.get(d) || null;
    }

    function firstFiniteNumber(...candidates) {
        for (let i = 0; i < candidates.length; i++) {
            const val = candidates[i];
            if (val !== null && val !== undefined && val !== "" && typeof val !== "boolean") {
                const n = Number(val);
                if (Number.isFinite(n)) return n;
            }
        }
        return null;
    }

    function fmtInt(val) {
        const num = firstFiniteNumber(val);
        if (num === null) return "--";
        const rounded = Math.round(num);
        return INT_FORMATTER ? INT_FORMATTER.format(rounded) : String(rounded);
    }

    function fmtDecimal(val, decimals = 1) {
        const num = firstFiniteNumber(val);
        if (num === null) return "--";
        const d = Math.max(0, Math.min(4, Number(decimals) || 0));
        const fmt = getDecimalFormatter(d);
        if (fmt) return fmt.format(num);
        return num.toFixed(d).replace(".", ",");
    }

    function formatMetricValue(val, format) {
        const num = firstFiniteNumber(val);
        if (num === null) return "--";
        if (format === "locale-int") return fmtInt(num);
        if (format === "decimal-1") return fmtDecimal(num, 1);
        return String(Math.round(num));
    }

    function formatDecimalComma(val, decimals = 1) {
        return fmtDecimal(val, decimals);
    }

    function escapeHtml(str) {
        if (str === null || str === undefined) return "";
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function escapeCssAttr(val) {
        const s = String(val === null || val === undefined ? "" : val);
        if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
            return CSS.escape(s);
        }
        return s.replace(/["\\]/g, "\\$&");
    }

    function parseLocalDateYMD(dateStr) {
        if (!dateStr || typeof dateStr !== "string") return null;
        const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return null;
        return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    }

    function formatLocalDateYMD(dateObj) {
        const d = dateObj instanceof Date ? dateObj : new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
    }

    function formatDateIndonesian(ymd) {
        if (!ymd || typeof ymd !== "string") return "--";
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd.trim());
        if (!m) return ymd;
        const year = m[1];
        const monIdx = parseInt(m[2], 10) - 1;
        const dayNum = parseInt(m[3], 10);
        if (monIdx < 0 || monIdx > 11 || !Number.isFinite(dayNum)) return ymd;
        return `${dayNum} ${ID_MONTHS_SHORT[monIdx]} ${year}`;
    }

    function formatDateIndo(dateStr) {
        if (!dateStr) return "";
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
        if (!m) return String(dateStr);
        const mIdx = parseInt(m[2], 10) - 1;
        const day = parseInt(m[3], 10);
        if (mIdx < 0 || mIdx > 11 || !Number.isFinite(day)) return String(dateStr);
        return `${day} ${ID_MONTHS_SHORT[mIdx]} ${m[1]}`;
    }

    function formatDateLabel(dateStr) {
        if (!dateStr) return "";
        const parts = String(dateStr).split("-");
        if (parts.length === 3) {
            return `${parts[2].slice(0, 2)}/${parts[1]}`;
        }
        return String(dateStr);
    }

    function formatActivityDateTime(localStr, calDate) {
        if (!localStr && !calDate) return "--";
        const str = String(localStr || calDate);
        const match = str.match(/(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
        if (!match) return str;
        const year = match[1];
        const monthIdx = parseInt(match[2], 10) - 1;
        const day = match[3];
        const hour = match[4];
        const minute = match[5];
        const monthName = ID_MONTHS_SHORT[monthIdx] || match[2];
        if (hour !== undefined && minute !== undefined) {
            return `${day} ${monthName} ${year}, ${hour}:${minute} WIB`;
        }
        return `${day} ${monthName} ${year}`;
    }

    function formatDuration(sec) {
        const num = firstFiniteNumber(sec);
        if (num === null || num <= 0) return "--";
        const totalSec = Math.round(num);
        const hrs = Math.floor(totalSec / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const secs = totalSec % 60;
        if (hrs > 0) return `${hrs}j ${mins}m ${secs}s`;
        return `${mins}m ${secs}s`;
    }

    function formatDurationJamMenit(seconds) {
        const num = firstFiniteNumber(seconds);
        if (num === null || num < 0) return "--";
        const totalMin = Math.round(num / 60);
        const hrs = Math.floor(totalMin / 60);
        const mins = totalMin % 60;
        if (hrs <= 0) return `${mins} menit`;
        if (mins <= 0) return `${hrs} jam`;
        return `${hrs} jam ${mins} menit`;
    }

    function formatSleepHM(sec) {
        const num = firstFiniteNumber(sec);
        if (num === null || num <= 0) return "--";
        const totalMin = Math.round(num / 60);
        const h = Math.floor(totalMin / 60);
        const m = totalMin % 60;
        if (h > 0) return `${h}j ${m}m`;
        return `${m}m`;
    }

    function formatMinutesHM(totalMin) {
        const num = firstFiniteNumber(totalMin);
        if (num === null) return "--";
        const mRound = Math.round(num);
        const sign = mRound < 0 ? "-" : "";
        const abs = Math.abs(mRound);
        const hrs = Math.floor(abs / 60);
        const mins = abs % 60;
        if (hrs > 0 && mins > 0) return `${sign}${hrs}j ${mins}m`;
        if (hrs > 0) return `${sign}${hrs}j 0m`;
        return `${sign}${mins}m`;
    }

    function formatRaceTime(sec) {
        const num = firstFiniteNumber(sec);
        if (num === null || num <= 0) return "00:00";
        const totalSec = Math.round(num);
        const h = Math.floor(totalSec / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        if (h > 0) {
            return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
        }
        return `${m}:${String(s).padStart(2, "0")}`;
    }

    function formatPredictionTime(sec) {
        const num = firstFiniteNumber(sec);
        if (num === null || num <= 0) return "--:--";
        const totalSec = Math.round(num);
        const h = Math.floor(totalSec / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        return h > 0
            ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
            : `${m}:${String(s).padStart(2, "0")}`;
    }

    function formatPacePerKm(paceSec) {
        const num = firstFiniteNumber(paceSec);
        if (num === null || num <= 0) return "--:-- /km";
        const totalSec = Math.round(num);
        const m = Math.floor(totalSec / 60);
        const s = totalSec % 60;
        return `${m}:${String(s).padStart(2, "0")} /km`;
    }

    function formatPaceOrSpeed(a) {
        if (!a || typeof a !== "object") return { label: "Pace Rata-rata", value: "--" };
        if (a.activity_type === "cycling") {
            let speedKmh = null;
            if (a.avg_speed_mps && a.avg_speed_mps > 0) {
                speedKmh = Number(a.avg_speed_mps) * 3.6;
            } else if (a.distance_m && a.distance_m > 0 && a.duration_sec && a.duration_sec > 0) {
                speedKmh = (Number(a.distance_m) / 1000) / (Number(a.duration_sec) / 3600);
            }
            return {
                label: "Kecepatan Rata-rata",
                value: speedKmh && Number.isFinite(speedKmh) ? `${fmtDecimal(speedKmh, 1)} km/jam` : "--"
            };
        }

        if (a.activity_type === "running" || a.activity_type === "walking") {
            let paceSec = firstFiniteNumber(a.avg_pace_sec_km);
            if ((!paceSec || paceSec <= 0) && a.distance_m && a.distance_m > 0 && a.duration_sec && a.duration_sec > 0) {
                paceSec = Number(a.duration_sec) / (Number(a.distance_m) / 1000);
            }
            if (paceSec !== null && paceSec > 0) {
                const totalSec = Math.round(paceSec);
                const paceMin = Math.floor(totalSec / 60);
                const paceRemSec = totalSec % 60;
                if (paceMin > 30 || (paceMin === 30 && paceRemSec > 0)) {
                    return { label: "Pace Rata-rata", value: "--" };
                }
                return {
                    label: "Pace Rata-rata",
                    value: `${paceMin}:${String(paceRemSec).padStart(2, "0")} /km`
                };
            }
        }
        return { label: "Pace Rata-rata", value: "--" };
    }

    function resolveSleepMetrics(day) {
        if (!day || typeof day !== "object") {
            return {
                hasData: false,
                actualSec: null,
                sessionSec: null,
                awakeSec: null,
                efficiencyPct: null,
                efficiencyLabel: "Data tidur kosong",
                conflict: false
            };
        }
        const toFiniteNonNeg = (v) => {
            if (v === null || v === undefined || v === "" || typeof v === "boolean") return null;
            const n = Number(v);
            return Number.isFinite(n) && n >= 0 ? n : null;
        };

        const rawTotal = toFiniteNonNeg(day.total_sleep_sec);
        const rawSession = toFiniteNonNeg(day.sleeping_seconds);
        const rawAwake = toFiniteNonNeg(day.awake_sec);
        const rawDeep = toFiniteNonNeg(day.deep_sleep_sec);
        const rawLight = toFiniteNonNeg(day.light_sleep_sec);
        const rawRem = toFiniteNonNeg(day.rem_sleep_sec);
        const stageSum = (rawDeep !== null || rawLight !== null || rawRem !== null)
            ? (rawDeep || 0) + (rawLight || 0) + (rawRem || 0)
            : null;

        let sessionSec = rawSession;
        if (sessionSec === null && rawTotal !== null && rawAwake !== null) {
            sessionSec = rawTotal + rawAwake;
        }

        let actualSec = null;
        if (rawTotal !== null && (rawTotal > 0 || rawSession === null || rawSession === 0)) {
            if (rawSession !== null && rawAwake !== null && rawAwake > 0 && Math.abs(rawTotal - rawSession) <= 60) {
                actualSec = (stageSum !== null && stageSum > 0 && stageSum <= rawSession)
                    ? stageSum
                    : Math.max(0, rawSession - rawAwake);
            } else {
                actualSec = rawTotal;
            }
        } else if (rawSession !== null) {
            if (rawAwake !== null) {
                actualSec = Math.max(0, rawSession - rawAwake);
            } else if (stageSum !== null && stageSum > 0 && stageSum <= rawSession) {
                actualSec = stageSum;
            } else {
                actualSec = rawSession;
            }
        } else if (stageSum !== null) {
            actualSec = stageSum;
        }

        if (actualSec === null && sessionSec === null) {
            return {
                hasData: false,
                actualSec: null,
                sessionSec: null,
                awakeSec: rawAwake,
                efficiencyPct: null,
                efficiencyLabel: "Data tidur kosong",
                conflict: false
            };
        }

        if (sessionSec === 0) {
            const conflict = actualSec !== null && actualSec > 0;
            return {
                hasData: true,
                actualSec: actualSec !== null ? actualSec : 0,
                sessionSec: 0,
                awakeSec: rawAwake,
                efficiencyPct: null,
                efficiencyLabel: conflict
                    ? "Data tidur tidak konsisten (aktual > sesi)"
                    : "Sesi tidur 0 menit",
                conflict
            };
        }

        if (sessionSec !== null && actualSec !== null && actualSec > sessionSec) {
            return {
                hasData: true,
                actualSec,
                sessionSec,
                awakeSec: rawAwake,
                efficiencyPct: null,
                efficiencyLabel: "Data tidur tidak konsisten (aktual > sesi)",
                conflict: true
            };
        }

        let efficiencyPct = null;
        let efficiencyLabel = "Efisiensi tidak tersedia";
        if (sessionSec !== null && sessionSec > 0 && actualSec !== null) {
            efficiencyPct = Math.round((actualSec / sessionSec) * 100);
            if (efficiencyPct >= 85) {
                efficiencyLabel = `Efisiensi Baik (${efficiencyPct}% dari sesi)`;
            } else if (efficiencyPct >= 75) {
                efficiencyLabel = `Efisiensi Cukup (${efficiencyPct}% dari sesi)`;
            } else {
                efficiencyLabel = `Efisiensi Rendah (${efficiencyPct}% dari sesi)`;
            }
        }

        return {
            hasData: true,
            actualSec,
            sessionSec,
            awakeSec: rawAwake,
            efficiencyPct,
            efficiencyLabel,
            conflict: false
        };
    }

    return Object.freeze({
        ID_MONTHS_SHORT,
        DEFAULT_STEP_GOAL: 5000,
        firstFiniteNumber,
        fmtInt,
        fmtDecimal,
        formatMetricValue,
        formatDecimalComma,
        escapeHtml,
        escapeCssAttr,
        parseLocalDateYMD,
        formatLocalDateYMD,
        formatDateIndonesian,
        formatDateIndo,
        formatDateLabel,
        formatActivityDateTime,
        formatDuration,
        formatDurationJamMenit,
        formatSleepHM,
        formatMinutesHM,
        formatRaceTime,
        formatPredictionTime,
        formatPacePerKm,
        formatPaceOrSpeed,
        resolveSleepMetrics
    });
})();

// =============================================================================
// 2. APP STATE (Centralized State, Persistence & ISO-Week Blueprint Reset)
// =============================================================================
const AppState = (() => {
    const STORAGE_KEYS = Object.freeze({
        THEME: "whoop_theme",
        RECOVERY_MODEL: "whoop_recovery_model",
        SLEEP_MODE: "whoop_sleep_mode",
        SLEEP_WAKE: "whoop_sleep_wake",
        ACTIVE_TAB: "garmin_active_tab_v1",
        CHART_RANGE: "garmin_chart_range_v1",
        PA_WINDOW: "garmin_pa_window_v1",
        WEEKLY_CHECKS: "garmin_weekly_checks_v1"
    });

    const state = {
        dashboardData: null,
        latestAnalyticsResult: null,
        isFetchingData: false,
        activeTab: "tab-overview",
        currentRange: 30,
        selectedPaWindow: 7,
        selectedCycleDate: null,
        selectedRecoveryModel: "whoop_pure",
        selectedSleepPlannerMode: "peak",
        selectedSleepPlannerWakeTime: "06:00",
        currentActivityFilter: "all",
        currentActivitySearch: "",
        currentActivitySort: "newest",
        selectedCompareActivityIds: [],
        activeKpiType: null,
        currentKpiTargetVal: null,
        activeRaceDistance: 5.0,
        userCustomizedRacePace: false,
        correlationSleepMode: "score",
        bodyBatteryMode: "peak",
        heatmapMode: "steps",
        strainRecoveryMode: "trend",
        journalImpactMetric: "recovery",
        journalFormDirty: false,
        selectedJournalEnergy: null,
        selectedJournalTags: new Set(),
        selectedHeatmapDate: null,
        selectedSleepDate: null,
        sleepArchHistoryCache: [],
        diagnosticFilterMode: "all",
        activitiesDisplayLimit: 30,
        hasAnimatedInitialMetrics: false,
        modalPreviousFocus: null,
        currentModalActivityId: null,
        toastTimer: null,
        activeCountUpMap: new WeakMap(),
        charts: {
            stepsChart: null,
            bodyBatteryChart: null,
            sleepChart: null,
            rhrChart: null,
            recoveryCorrelationChart: null,
            sleepArchitectureChart: null,
            trainingLoadScatterChart: null,
            sleepDebtChart: null,
            strainRecoveryChart: null
        }
    };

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
            if (typeof localStorage !== "undefined") {
                localStorage.setItem(key, String(value));
                return true;
            }
        } catch (_) {
            return false;
        }
        return false;
    }

    function getCurrentISOWeekKey(refDate = new Date()) {
        const d = refDate instanceof Date ? refDate : new Date();
        const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
        const dayNum = utc.getUTCDay() || 7;
        utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
        const weekNo = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
        return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
    }

    function sanitizeDayChecksMap(rawMap) {
        const out = {};
        if (!rawMap || typeof rawMap !== "object" || Array.isArray(rawMap)) return out;
        for (let i = 1; i <= 7; i++) {
            const k = String(i);
            if (rawMap[k]) out[k] = true;
        }
        return out;
    }

    function readWeeklyChecks() {
        const curWeekKey = getCurrentISOWeekKey();
        try {
            if (typeof localStorage === "undefined") return {};
            const raw = localStorage.getItem(STORAGE_KEYS.WEEKLY_CHECKS);
            if (!raw) return {};
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

            // Structured schema: { weekKey: "<YYYY-Www>", checks: { "1": true, ... } }
            if (typeof parsed.weekKey === "string" && parsed.checks && typeof parsed.checks === "object") {
                if (parsed.weekKey !== curWeekKey) {
                    const resetEnvelope = { weekKey: curWeekKey, checks: {} };
                    try {
                        localStorage.setItem(STORAGE_KEYS.WEEKLY_CHECKS, JSON.stringify(resetEnvelope));
                    } catch (_) {}
                    return {};
                }
                return sanitizeDayChecksMap(parsed.checks);
            }

            // Legacy flat-object migration: { "1": true, ... }
            const migratedChecks = sanitizeDayChecksMap(parsed);
            try {
                localStorage.setItem(
                    STORAGE_KEYS.WEEKLY_CHECKS,
                    JSON.stringify({ weekKey: curWeekKey, checks: migratedChecks })
                );
            } catch (_) {}
            return migratedChecks;
        } catch (_) {
            return {};
        }
    }

    function writeWeeklyChecks(mapOrEnvelope) {
        const curWeekKey = getCurrentISOWeekKey();
        const rawChecks = (mapOrEnvelope && typeof mapOrEnvelope === "object" && mapOrEnvelope.checks && typeof mapOrEnvelope.checks === "object")
            ? mapOrEnvelope.checks
            : mapOrEnvelope;
        const envelope = {
            weekKey: curWeekKey,
            checks: sanitizeDayChecksMap(rawChecks)
        };
        try {
            if (typeof localStorage === "undefined") return false;
            localStorage.setItem(STORAGE_KEYS.WEEKLY_CHECKS, JSON.stringify(envelope));
            return true;
        } catch (_) {
            return false;
        }
    }

    function hydratePersistedUiState() {
        const savedTab = safeLSGet(STORAGE_KEYS.ACTIVE_TAB, "tab-overview");
        if (savedTab === "tab-overview" || savedTab === "tab-insights" || savedTab === "tab-performance") {
            state.activeTab = savedTab;
        }
        const savedRange = parseInt(safeLSGet(STORAGE_KEYS.CHART_RANGE, "30"), 10);
        if ([7, 14, 30, 90].includes(savedRange)) {
            state.currentRange = savedRange;
        }
        const savedPa = parseInt(safeLSGet(STORAGE_KEYS.PA_WINDOW, "7"), 10);
        if (savedPa === 7 || savedPa === 30) {
            state.selectedPaWindow = savedPa;
        }
        state.selectedRecoveryModel = safeLSGet(STORAGE_KEYS.RECOVERY_MODEL, "whoop_pure") === "hybrid"
            ? "hybrid"
            : "whoop_pure";
        const savedSleepMode = safeLSGet(STORAGE_KEYS.SLEEP_MODE, "peak");
        state.selectedSleepPlannerMode = ["peak", "perform", "get_by"].includes(savedSleepMode)
            ? savedSleepMode
            : "peak";
        const savedWake = safeLSGet(STORAGE_KEYS.SLEEP_WAKE, "06:00");
        state.selectedSleepPlannerWakeTime = /^\d{2}:\d{2}$/.test(savedWake) ? savedWake : "06:00";
    }

    function getSelectedOrLatestDailyRow() {
        const data = state.dashboardData;
        if (!data || !Array.isArray(data.daily_history) || data.daily_history.length === 0) {
            return { row: null, isSelected: false, dateStr: null };
        }
        if (typeof state.selectedCycleDate === "string" && state.selectedCycleDate) {
            const match = data.daily_history.find(d => d && d.calendar_date === state.selectedCycleDate);
            return { row: match || null, isSelected: true, dateStr: state.selectedCycleDate };
        }
        const latest = data.daily_history.find(d => d && (d.total_steps !== null || d.resting_hr !== null))
            || data.daily_history[0];
        return { row: latest, isSelected: false, dateStr: latest ? latest.calendar_date : null };
    }

    function resolveActiveCycleDate(res) {
        const dates = (res && res.recovery && Array.isArray(res.recovery.chronological))
            ? res.recovery.chronological.map(r => r.calendar_date).filter(Boolean)
            : [];
        if (state.selectedCycleDate && dates.includes(state.selectedCycleDate)) {
            return state.selectedCycleDate;
        }
        if (state.selectedCycleDate && res && res.recovery && res.recovery.byDate && res.recovery.byDate[state.selectedCycleDate]) {
            return state.selectedCycleDate;
        }
        return (res && res.latestDate) || (dates.length ? dates[dates.length - 1] : null);
    }

    state.STORAGE_KEYS = STORAGE_KEYS;
    state.safeLSGet = safeLSGet;
    state.safeLSSet = safeLSSet;
    state.getCurrentISOWeekKey = getCurrentISOWeekKey;
    state.readWeeklyChecks = readWeeklyChecks;
    state.writeWeeklyChecks = writeWeeklyChecks;
    state.hydratePersistedUiState = hydratePersistedUiState;
    state.getSelectedOrLatestDailyRow = getSelectedOrLatestDailyRow;
    state.resolveActiveCycleDate = resolveActiveCycleDate;

    return state;
})();

// =============================================================================
// 3. APP CHARTS (Theme Palette, 9 Chart.js Charts & 9 Interactive Offline SVGs)
// =============================================================================
const chartDefaults = {
    color: "#435048",
    font: {
        family: "'Plus Jakarta Sans', sans-serif",
        size: 11
    }
};
if (typeof Chart !== "undefined" && Chart.defaults) {
    Chart.defaults.color = chartDefaults.color;
    if (Chart.defaults.font) {
        Chart.defaults.font.family = chartDefaults.font.family;
    }
}

const CHART_TOOLTIP_STYLE = {
    backgroundColor: "#19211c",
    borderColor: "rgba(25, 33, 28, 0.22)",
    borderWidth: 1,
    titleColor: "#faf7f1",
    bodyColor: "#e8e1d3",
    padding: 10,
    cornerRadius: 8
};

const SPORT_COLOR_MAP = {
    running: "#135e42",
    cycling: "#9e3b18",
    strength_training: "#854b07",
    walking: "#1a5470",
    paddelball: "#256f91",
    tennis_v2: "#1f7a58",
    breathwork: "#574e42"
};

const zoneDefs = [
    { label: "Z1 <115", color: "#7a7165" },
    { label: "Z2 115–134", color: "#1f7a58" },
    { label: "Z3 135–151", color: "#256f91" },
    { label: "Z4 152–167", color: "#b56b0d" },
    { label: "Z5 168+", color: "#c92a3e" }
];

const ACTIVITY_TYPE_LABELS = {
    running: "Lari",
    cycling: "Sepeda",
    strength_training: "Strength",
    walking: "Jalan Kaki",
    paddelball: "Padel",
    tennis_v2: "Tenis",
    breathwork: "Breathwork"
};

const AppCharts = (() => {
    const F = AppFormatters;

    function isCompactViewport() {
        return typeof window !== "undefined" && typeof window.innerWidth === "number" && window.innerWidth <= 640;
    }

    function isVeryNarrowViewport() {
        return typeof window !== "undefined" && typeof window.innerWidth === "number" && window.innerWidth <= 480;
    }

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
        if (typeof getComputedStyle === "function" && typeof document !== "undefined" && document.documentElement) {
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
            const oxblood = readVar("--accent-oxblood", "#ff7585");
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
                oxbloodSoft: "rgba(255, 117, 133, 0.76)",
                oxbloodGradTop: "rgba(255, 117, 133, 0.28)",
                oxbloodGradBottom: "rgba(255, 117, 133, 0.02)",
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
                    readVar("--hr-z5", "#ff7585")
                ]
            };
        }

        const pine = readVar("--accent-pine", "#135e42");
        const terracotta = readVar("--accent-terracotta", "#8a3112");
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
            textMuted: readVar("--text-muted", "#4b5750"),
            gridColor: "rgba(25, 33, 28, 0.08)",
            zeroLineColor: "rgba(25, 33, 28, 0.22)",
            pointBorderColor: "#ffffff",
            pine,
            pineSoft: "rgba(19, 94, 66, 0.42)",
            pineMid: "rgba(19, 94, 66, 0.45)",
            pineHover: "#135e42",
            pineFill: "rgba(19, 94, 66, 0.12)",
            terracotta,
            terracottaSoft: "rgba(138, 49, 18, 0.72)",
            terracottaFill: "rgba(138, 49, 18, 0.10)",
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
                fallback: "#4b5750"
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
        if (val === null || val === undefined || val === "" || typeof val === "boolean") return null;
        const n = Number(val);
        return Number.isFinite(n) ? n : null;
    }

    function svgCoord(val, fallback = 0) {
        const n = Number(val);
        return Number.isFinite(n) ? Number(n.toFixed(1)) : fallback;
    }

    function buildSvgEmptyChart(title, message) {
        const pal = getThemePalette();
        const safeTitle = F.escapeHtml(title || "Grafik Telemetri");
        const safeMsg = F.escapeHtml(message || "Belum ada data untuk ditampilkan");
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
            const lbl = Math.abs(val) >= 1000
                ? F.fmtInt(val)
                : (Number.isInteger(val) ? String(val) : F.fmtDecimal(val, 1));
            return `<line x1="${pad.left}" y1="${y}" x2="${pad.left + plotW}" y2="${y}" stroke="${pal.gridColor}" stroke-width="1"/>
                    <text x="${pad.left - 6}" y="${svgCoord(y + 3)}" text-anchor="end" fill="${pal.textMuted}" font-size="9.5" font-family="JetBrains Mono, monospace">${F.escapeHtml(lbl)}</text>`;
        }).join("");

        const xTicks = [];
        if (labels && labels.length > 0) {
            const idxs = labels.length === 1 ? [0] : (labels.length === 2 ? [0, 1] : [0, Math.floor((labels.length - 1) / 2), labels.length - 1]);
            idxs.forEach(idx => {
                const x = labels.length === 1
                    ? pad.left + plotW / 2
                    : pad.left + (idx / (labels.length - 1)) * plotW;
                const anchor = idx === 0 ? "start" : (idx === labels.length - 1 ? "end" : "middle");
                xTicks.push(`<text x="${svgCoord(x)}" y="${h - 6}" text-anchor="${anchor}" fill="${pal.textMuted}" font-size="9.5" font-family="JetBrains Mono, monospace">${F.escapeHtml(labels[idx] || "")}</text>`);
            });
        }

        let legendSvg = "";
        if (legendItems && legendItems.length > 0) {
            let curX = pad.left;
            legendSvg = legendItems.map(item => {
                const g = `<g transform="translate(${curX}, 12)">
                    <rect x="0" y="-7" width="8" height="8" rx="2" fill="${F.escapeHtml(item.color)}"/>
                    <text x="12" y="0" fill="${pal.textSecondary}" font-size="10" font-weight="600" font-family="Plus Jakarta Sans, sans-serif">${F.escapeHtml(item.label)}</text>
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
        const steps = safeHist.map(d => svgSafeNum(d && d.total_steps));
        const goals = safeHist.map(d => {
            const g = svgSafeNum(d && d.step_goal);
            return g !== null && g > 0 ? g : F.DEFAULT_STEP_GOAL;
        });
        const maxVal = Math.max(1000, ...steps.map(s => s ?? 0), ...goals) * 1.08;
        const w = 560, h = 200, pad = { top: 26, right: 16, bottom: 24, left: 46 };
        const plotW = w - pad.left - pad.right;
        const plotH = h - pad.top - pad.bottom;
        const stepSlot = plotW / Math.max(1, safeHist.length);
        const barW = Math.max(2, Math.min(22, stepSlot * 0.68));
        const labels = safeHist.map(d => F.formatDateLabel(d && d.calendar_date));

        const bars = steps.map((val, i) => {
            if (val === null) return "";
            const barH = svgCoord(Math.max(0, (val / maxVal) * plotH));
            const x = svgCoord(pad.left + i * stepSlot + (stepSlot - barW) / 2);
            const y = svgCoord(pad.top + plotH - barH);
            const fill = val >= goals[i] ? pal.pine : pal.pineSoft;
            const dateLabel = F.formatDateIndonesian(safeHist[i] && safeHist[i].calendar_date);
            const tip = `${dateLabel}: ${F.fmtInt(val)} langkah (Target ${F.fmtInt(goals[i])})`;
            return `<rect class="offline-svg-hit" x="${x}" y="${y}" width="${svgCoord(barW)}" height="${Math.max(2, barH)}" rx="2" fill="${fill}" data-tooltip="${F.escapeHtml(tip)}"/>`;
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
        const labels = safeHist.map(d => F.formatDateLabel(d && d.calendar_date));

        if (mode === "balance") {
            const charged = safeHist.map(d => svgSafeNum(d && d.body_battery_charged));
            const drained = safeHist.map(d => {
                const v = svgSafeNum(d && d.body_battery_drained);
                return v !== null ? -Math.abs(v) : null;
            });
            const allVals = [...charged, ...drained].filter(v => v !== null);
            if (allVals.length === 0) return buildSvgEmptyChart("Body Battery Balance", "Belum ada data charged/drained");
            const maxAbs = Math.max(20, ...allVals.map(v => Math.abs(v)));
            const zeroY = svgCoord(pad.top + plotH / 2);
            const slot = plotW / Math.max(1, safeHist.length);
            const barW = Math.max(2, Math.min(20, slot * 0.65));

            const bars = safeHist.map((d, i) => {
                const x = svgCoord(pad.left + i * slot + (slot - barW) / 2);
                const dtLbl = F.formatDateIndonesian(d && d.calendar_date);
                const chStr = charged[i] !== null ? `+${F.fmtInt(charged[i])}` : "--";
                const drStr = drained[i] !== null ? F.fmtInt(drained[i]) : "--";
                const tip = `${dtLbl}: Charged ${chStr} • Drained ${drStr}`;
                let out = "";
                if (charged[i] !== null) {
                    const bh = svgCoord((charged[i] / maxAbs) * (plotH / 2));
                    out += `<rect class="offline-svg-hit" x="${x}" y="${svgCoord(zeroY - bh)}" width="${svgCoord(barW)}" height="${bh}" rx="2" fill="${pal.pine}" data-tooltip="${F.escapeHtml(tip)}"/>`;
                }
                if (drained[i] !== null) {
                    const bh = svgCoord((Math.abs(drained[i]) / maxAbs) * (plotH / 2));
                    out += `<rect class="offline-svg-hit" x="${x}" y="${zeroY}" width="${svgCoord(barW)}" height="${bh}" rx="2" fill="${pal.oxblood}" data-tooltip="${F.escapeHtml(tip)}"/>`;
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
            const dtLbl = F.formatDateIndonesian(d && d.calendar_date);
            const tip = `${dtLbl}: BB Peak ${bb !== null ? F.fmtInt(bb) : "--"} • Stres ${st !== null ? F.fmtInt(st) : "--"}`;
            if (bb !== null) bbPts.push({ x: svgCoord(x), y: svgCoord(pad.top + plotH - (Math.max(0, Math.min(100, bb)) / 100) * plotH), tip });
            if (st !== null) stressPts.push({ x: svgCoord(x), y: svgCoord(pad.top + plotH - (Math.max(0, Math.min(100, st)) / 100) * plotH), tip });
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
            ${stressPts.length >= 2 ? `<polyline points="${stressPoly}" fill="none" stroke="${pal.oxblood}" stroke-width="1.8" stroke-dasharray="4 3"/>` : ""}
            ${bbPts.map(p => `<circle class="offline-svg-hit" cx="${p.x}" cy="${p.y}" r="3.4" fill="${pal.terracotta}" data-tooltip="${F.escapeHtml(p.tip)}"/>`).join("")}
            ${stressPts.map(p => `<circle class="offline-svg-hit" cx="${p.x}" cy="${p.y}" r="2.6" fill="${pal.oxblood}" fill-opacity="0.85" data-tooltip="${F.escapeHtml(p.tip)}"/>`).join("")}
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
        const labels = safeHist.map(d => F.formatDateLabel(d && d.calendar_date));

        let hasAny = false;
        const bars = safeHist.map((d, i) => {
            const sc = svgSafeNum(d && d.sleep_score);
            if (sc === null) return "";
            hasAny = true;
            const clamped = Math.max(0, Math.min(100, sc));
            const bh = svgCoord((clamped / 100) * plotH);
            const x = svgCoord(pad.left + i * slot + (slot - barW) / 2);
            const y = svgCoord(pad.top + plotH - bh);
            const sm = F.resolveSleepMetrics(d);
            const durText = (sm.hasData && sm.actualSec !== null) ? F.formatSleepHM(sm.actualSec) : "--";
            const tip = `${F.formatDateIndonesian(d && d.calendar_date)}: Skor ${F.fmtInt(sc)} • Durasi ${durText}`;
            return `<rect class="offline-svg-hit" x="${x}" y="${y}" width="${svgCoord(barW)}" height="${bh}" rx="2" fill="${pal.fjordSoft}" data-tooltip="${F.escapeHtml(tip)}"/>`;
        }).join("");

        const durPts = [];
        safeHist.forEach((d, i) => {
            const sm = F.resolveSleepMetrics(d);
            const sec = (sm.hasData && !sm.conflict && sm.actualSec !== null)
                ? sm.actualSec
                : svgSafeNum(d && (d.sleeping_seconds != null ? d.sleeping_seconds : d.total_sleep_sec));
            if (sec !== null && sec > 0) {
                hasAny = true;
                const hrs = Math.max(0, Math.min(12, sec / 3600));
                const x = svgCoord(pad.left + i * slot + slot / 2);
                const y = svgCoord(pad.top + plotH - (hrs / 12) * plotH);
                const sc = svgSafeNum(d && d.sleep_score);
                const tip = `${F.formatDateIndonesian(d && d.calendar_date)}: ${F.fmtDecimal(sec / 3600, 1)} jam • Skor ${sc !== null ? F.fmtInt(sc) : "--"}`;
                durPts.push({ x, y, tip });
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
            ${durPts.map(p => `<circle class="offline-svg-hit" cx="${p.x}" cy="${p.y}" r="3.2" fill="${pal.terracotta}" data-tooltip="${F.escapeHtml(p.tip)}"/>`).join("")}
        </svg>`;
    }

    function buildRhrOfflineSvg(history) {
        const safeHist = Array.isArray(history) ? history : [];
        const valid = [];
        safeHist.forEach((d, i) => {
            const rhr = svgSafeNum(d && d.resting_hr);
            if (rhr !== null && rhr > 0) {
                valid.push({
                    idx: i,
                    val: rhr,
                    tip: `${F.formatDateIndonesian(d && d.calendar_date)}: ${F.fmtInt(rhr)} bpm`
                });
            }
        });
        if (valid.length === 0) return buildSvgEmptyChart("Resting Heart Rate (RHR)", "Belum ada data RHR");

        const pal = getThemePalette();
        const rhrAreaFill = pal.isDark ? "rgba(255,117,133,0.14)" : "rgba(166,31,49,0.10)";
        const w = 560, h = 200, pad = { top: 26, right: 16, bottom: 24, left: 40 };
        const plotW = w - pad.left - pad.right;
        const plotH = h - pad.top - pad.bottom;
        const labels = safeHist.map(d => F.formatDateLabel(d && d.calendar_date));

        const minRaw = Math.min(...valid.map(v => v.val));
        const maxRaw = Math.max(...valid.map(v => v.val));
        let minVal = Math.min(45, Math.floor(minRaw - 2));
        let maxVal = Math.max(65, Math.ceil(maxRaw + 2));
        if (minVal === maxVal) { minVal -= 5; maxVal += 5; }

        const pts = valid.map(item => {
            const x = safeHist.length <= 1 ? pad.left + plotW / 2 : pad.left + (item.idx / (safeHist.length - 1)) * plotW;
            const y = pad.top + plotH - ((item.val - minVal) / (maxVal - minVal)) * plotH;
            return { x: svgCoord(x), y: svgCoord(y), tip: item.tip };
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
            ${pts.map(p => `<circle class="offline-svg-hit" cx="${p.x}" cy="${p.y}" r="3.4" fill="${pal.oxblood}" data-tooltip="${F.escapeHtml(p.tip)}"/>`).join("")}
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
        const labels = safeHist.map(d => F.formatDateLabel(d && d.calendar_date));
        const isDur = sleepMode === "duration";

        let hasAny = false;
        const bars = safeHist.map((d, i) => {
            if (!d) return "";
            let norm = null;
            let sleepText = "--";
            if (isDur) {
                const sm = F.resolveSleepMetrics(d);
                const sec = (sm.hasData && !sm.conflict && sm.actualSec !== null)
                    ? sm.actualSec
                    : svgSafeNum(d.sleeping_seconds != null ? d.sleeping_seconds : d.total_sleep_sec);
                if (sec !== null && sec > 0) {
                    norm = Math.max(0, Math.min(100, ((sec / 3600) / 12) * 100));
                    sleepText = `${F.fmtDecimal(sec / 3600, 1)}j`;
                }
            } else {
                const sc = svgSafeNum(d.sleep_score);
                if (sc !== null) {
                    norm = Math.max(0, Math.min(100, sc));
                    sleepText = `Skor ${F.fmtInt(sc)}`;
                }
            }
            if (norm === null) return "";
            hasAny = true;
            const bh = svgCoord((norm / 100) * plotH);
            const x = svgCoord(pad.left + i * slot + (slot - barW) / 2);
            const y = svgCoord(pad.top + plotH - bh);
            const bb = svgSafeNum(d.body_battery_max);
            const rhr = svgSafeNum(d.resting_hr);
            const tip = `${F.formatDateIndonesian(d.calendar_date)}: ${sleepText} • BB ${bb !== null ? F.fmtInt(bb) : "--"} • RHR ${rhr !== null ? F.fmtInt(rhr) : "--"} bpm`;
            return `<rect class="offline-svg-hit" x="${x}" y="${y}" width="${svgCoord(barW)}" height="${bh}" rx="2" fill="${sleepBarFill}" data-tooltip="${F.escapeHtml(tip)}"/>`;
        }).join("");

        const bbPts = [];
        const rhrPts = [];
        safeHist.forEach((d, i) => {
            if (!d) return;
            const x = svgCoord(pad.left + i * slot + slot / 2);
            const bb = svgSafeNum(d.body_battery_max);
            const rhr = svgSafeNum(d.resting_hr);
            const dtLbl = F.formatDateIndonesian(d.calendar_date);
            if (bb !== null) {
                hasAny = true;
                bbPts.push({
                    x,
                    y: svgCoord(pad.top + plotH - (Math.max(0, Math.min(100, bb)) / 100) * plotH),
                    tip: `${dtLbl}: Body Battery Peak ${F.fmtInt(bb)}`
                });
            }
            if (rhr !== null) {
                hasAny = true;
                const normRhr = Math.max(0, Math.min(100, ((rhr - 40) / 30) * 100));
                rhrPts.push({
                    x,
                    y: svgCoord(pad.top + plotH - (normRhr / 100) * plotH),
                    tip: `${dtLbl}: RHR ${F.fmtInt(rhr)} bpm`
                });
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
            ${bbPts.length >= 2 ? `<polyline points="${bbPts.map(p => `${p.x},${p.y}`).join(" ")}" fill="none" stroke="${pal.terracotta}" stroke-width="2"/>` : ""}
            ${rhrPts.length >= 2 ? `<polyline points="${rhrPts.map(p => `${p.x},${p.y}`).join(" ")}" fill="none" stroke="${pal.oxblood}" stroke-width="1.8" stroke-dasharray="4 3"/>` : ""}
            ${bbPts.map(p => `<circle class="offline-svg-hit" cx="${p.x}" cy="${p.y}" r="2.6" fill="${pal.terracotta}" data-tooltip="${F.escapeHtml(p.tip)}"/>`).join("")}
            ${rhrPts.map(p => `<circle class="offline-svg-hit" cx="${p.x}" cy="${p.y}" r="2.4" fill="${pal.oxblood}" data-tooltip="${F.escapeHtml(p.tip)}"/>`).join("")}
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
        const labels = safeHist.map(d => F.formatDateLabel(d && d.calendar_date));

        const stackBars = safeHist.map((d, i) => {
            if (!d) return "";
            const deepSec = Math.max(0, svgSafeNum(d.deep_sleep_sec) ?? 0);
            const remSec = Math.max(0, svgSafeNum(d.rem_sleep_sec) ?? 0);
            const lightSec = Math.max(0, svgSafeNum(d.light_sleep_sec) ?? 0);
            const awakeSec = Math.max(0, svgSafeNum(d.awake_sec) ?? 0);
            const segs = [
                { hrs: deepSec / 3600, color: pal.sleepDeep },
                { hrs: remSec / 3600, color: pal.sleepRem },
                { hrs: lightSec / 3600, color: pal.lightSleep },
                { hrs: awakeSec / 3600, color: pal.sleepAwake }
            ];
            let curY = pad.top + plotH;
            const x = svgCoord(pad.left + i * slot + (slot - barW) / 2);
            const rects = segs.map(s => {
                if (s.hrs <= 0) return "";
                const sh = svgCoord((s.hrs / scaleMax) * plotH);
                curY = svgCoord(curY - sh);
                return `<rect x="${x}" y="${curY}" width="${svgCoord(barW)}" height="${sh}" fill="${s.color}"/>`;
            }).join("");
            if (!rects) return "";
            const dateStr = d.calendar_date ? String(d.calendar_date) : "";
            const tip = `${F.formatDateIndonesian(dateStr)}: Deep ${F.formatSleepHM(deepSec)} • REM ${F.formatSleepHM(remSec)} • Light ${F.formatSleepHM(lightSec)}`;
            return `<g class="offline-svg-hit offline-sleep-bar" data-sleep-date="${F.escapeHtml(dateStr)}" data-tooltip="${F.escapeHtml(tip)}" tabindex="0" role="button" aria-label="${F.escapeHtml(tip)}">${rects}</g>`;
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

    function buildSleepDebtOfflineSvg(rows14) {
        const rows = Array.isArray(rows14) ? rows14 : [];
        if (rows.length === 0) return buildSvgEmptyChart("Sleep Debt 14 Hari", "Belum ada riwayat tidur");
        const pal = getThemePalette();

        const balances = rows.map(r => {
            const actual = svgSafeNum(r && r.sleepActualMin);
            const needed = svgSafeNum(r && r.sleepNeededLastNightMin);
            const baseline = (needed !== null && needed > 0) ? needed : 450;
            return actual !== null ? Math.round(actual - baseline) : null;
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
        const labels = rows.map(r => F.formatDateLabel(r && r.calendar_date));

        const axes = buildOfflineSeriesAxes(w, h, pad, -maxAbsBal, maxAbsBal, labels, [
            { label: "Surplus (+m)", color: pal.pine },
            { label: "Defisit (-m)", color: pal.oxblood },
            { label: "Sleep Debt (m)", color: pal.fjord }
        ]);

        const bars = rows.map((r, i) => {
            const bal = balances[i];
            if (bal === null) return "";
            const x = svgCoord(pad.left + i * slot + (slot - barW) / 2);
            const bh = svgCoord((Math.abs(bal) / maxAbsBal) * (plotH / 2));
            const dtLbl = F.formatDateIndonesian(r && r.calendar_date);
            const tip = `${dtLbl}: ${bal >= 0 ? "+" : ""}${F.fmtInt(bal)} mnt • Debt ${F.fmtInt(debts[i])} mnt`;
            if (bal >= 0) {
                return `<rect class="offline-svg-hit" x="${x}" y="${svgCoord(zeroY - bh)}" width="${svgCoord(barW)}" height="${Math.max(2, bh)}" rx="2" fill="${pal.pine}" data-tooltip="${F.escapeHtml(tip)}"/>`;
            }
            return `<rect class="offline-svg-hit" x="${x}" y="${zeroY}" width="${svgCoord(barW)}" height="${Math.max(2, bh)}" rx="2" fill="${pal.oxblood}" data-tooltip="${F.escapeHtml(tip)}"/>`;
        }).join("");

        const debtPts = debts.map((d, i) => {
            const x = svgCoord(pad.left + i * slot + slot / 2);
            const y = svgCoord(pad.top + plotH - (Math.min(maxDebt, Math.max(0, d)) / maxDebt) * plotH);
            const dtLbl = F.formatDateIndonesian(rows[i] && rows[i].calendar_date);
            return { x, y, tip: `${dtLbl}: Sleep Debt ${F.fmtInt(d)} mnt` };
        });

        return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sleep Debt 14 Hari">
            <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
            ${axes}
            <line x1="${pad.left}" y1="${zeroY}" x2="${pad.left + plotW}" y2="${zeroY}" stroke="${pal.zeroLineColor}" stroke-width="1"/>
            ${bars}
            ${debtPts.length >= 2 ? `<polyline points="${debtPts.map(p => `${p.x},${p.y}`).join(" ")}" fill="none" stroke="${pal.fjord}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
            ${debtPts.map(p => `<circle class="offline-svg-hit" cx="${p.x}" cy="${p.y}" r="2.8" fill="${pal.fjord}" data-tooltip="${F.escapeHtml(p.tip)}"/>`).join("")}
        </svg>`;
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
                const tip = `${p.strainDate || "--"} Strain ${F.fmtDecimal(strainVal, 1)} -> ${p.recoveryDate || "--"} Rec ${F.fmtInt(recVal)}%`;
                return `<circle class="offline-svg-hit" cx="${cx}" cy="${cy}" r="4.5" fill="${col}" fill-opacity="0.88" stroke="${pal.pointBorderColor}" stroke-width="1" data-tooltip="${F.escapeHtml(tip)}"/>`;
            }).join("");

            return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Kuadran Strain vs Recovery">
                <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
                <text x="${pad.left}" y="14" fill="${pal.textSecondary}" font-size="10" font-weight="600" font-family="Plus Jakarta Sans, sans-serif">Day Strain(t) [0-21] vs Recovery(t+1) [0-100%]</text>
                ${grid}
                ${circles}
                <text x="${pad.left}" y="${h - 8}" fill="${pal.textMuted}" font-size="9.5" font-family="JetBrains Mono, monospace">0</text>
                <text x="${svgCoord(pad.left + plotW / 2)}" y="${h - 8}" text-anchor="middle" fill="${pal.textMuted}" font-size="9.5" font-family="JetBrains Mono, monospace">10,5</text>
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
        const labels = safeRows.map(r => F.formatDateLabel(r && r.calendar_date));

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
            const rv = svgSafeNum(r && r.recoveryScore);
            const tip = `${F.formatDateIndonesian(r && r.calendar_date)}: Strain ${F.fmtDecimal(st, 1)} • Recovery ${rv !== null ? F.fmtInt(rv) + "%" : "--"}`;
            return `<rect class="offline-svg-hit" x="${x}" y="${y}" width="${svgCoord(barW)}" height="${Math.max(2, normH)}" rx="2" fill="${pal.terracottaSoft}" data-tooltip="${F.escapeHtml(tip)}"/>`;
        }).join("");

        const recPts = [];
        safeRows.forEach((r, i) => {
            const rv = svgSafeNum(r && r.recoveryScore);
            if (rv === null) return;
            const x = svgCoord(pad.left + i * slot + slot / 2);
            const y = svgCoord(pad.top + plotH - (Math.min(100, Math.max(0, rv)) / 100) * plotH);
            const st = svgSafeNum(r && r.dayStrain);
            const tip = `${F.formatDateIndonesian(r && r.calendar_date)}: Recovery ${F.fmtInt(rv)}% • Strain ${st !== null ? F.fmtDecimal(st, 1) : "--"}`;
            recPts.push({ x, y, tip });
        });

        return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Tren Strain dan Recovery">
            <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
            ${axes}
            ${bars}
            ${recPts.length >= 2 ? `<polyline points="${recPts.map(p => `${p.x},${p.y}`).join(" ")}" fill="none" stroke="${pal.pine}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
            ${recPts.map(p => `<circle class="offline-svg-hit" cx="${p.x}" cy="${p.y}" r="3" fill="${pal.pine}" data-tooltip="${F.escapeHtml(p.tip)}"/>`).join("")}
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
            if (ae === null && an === null) return;
            pts.push({
                x: Math.max(0, Math.min(5, ae ?? 0)),
                y: Math.max(0, Math.min(5, an ?? 0)),
                color: pal.sportColors[a.activity_type] || pal.textMuted,
                name: a.activity_name || (ACTIVITY_TYPE_LABELS[a.activity_type] || a.activity_type || "Latihan"),
                activityId: a.activity_id != null ? String(a.activity_id) : "",
                dateStr: F.formatDateIndo(a.calendar_date || (a.start_time_local ? String(a.start_time_local).slice(0, 10) : ""))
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
            const tip = `${p.name}${p.dateStr ? " (" + p.dateStr + ")" : ""}: Aero ${F.fmtDecimal(p.x, 1)} / Anaero ${F.fmtDecimal(p.y, 1)}`;
            const idAttr = p.activityId ? ` data-activity-id="${F.escapeHtml(p.activityId)}" tabindex="0" role="button"` : "";
            return `<circle class="offline-svg-hit" cx="${cx}" cy="${cy}" r="4.8" fill="${F.escapeHtml(p.color)}" fill-opacity="0.88" stroke="${pal.pointBorderColor}" stroke-width="1"${idAttr} data-tooltip="${F.escapeHtml(tip)}"><title>${F.escapeHtml(tip)}</title></circle>`;
        }).join("");

        return `<svg class="offline-svg-chart" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Aerobic vs Anaerobic Training Effect Matrix">
            <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${pal.bgElevated}"/>
            <text x="${pad.left}" y="14" fill="${pal.textSecondary}" font-size="10" font-weight="600" font-family="Plus Jakarta Sans, sans-serif">Aerobic (X) vs Anaerobic Training Effect (Y)</text>
            ${grid}
            ${circles}
        </svg>`;
    }

    function ensureOfflineTooltipElement(fallback) {
        if (!fallback || typeof fallback.querySelector !== "function") return null;
        let tipEl = fallback.querySelector(".offline-svg-tooltip");
        if (!tipEl && typeof document !== "undefined" && typeof document.createElement === "function") {
            tipEl = document.createElement("div");
            tipEl.className = "offline-svg-tooltip is-hidden";
            tipEl.setAttribute("role", "tooltip");
            if (typeof fallback.appendChild === "function") {
                fallback.appendChild(tipEl);
            }
        }
        return tipEl;
    }

    function showChartOfflineFallback(canvas, svgOrMessage) {
        if (!canvas) return;
        const parent = canvas.parentNode;
        if (parent && typeof parent.querySelector === "function") {
            let fallback = parent.querySelector(".chart-offline-fallback");
            if (!fallback && typeof document !== "undefined" && typeof document.createElement === "function") {
                fallback = document.createElement("div");
                fallback.className = "chart-offline-fallback";
                if (typeof parent.appendChild === "function") {
                    parent.appendChild(fallback);
                }
            }
            if (fallback) {
                if (typeof svgOrMessage === "string" && svgOrMessage.trim().startsWith("<svg")) {
                    fallback.innerHTML = svgOrMessage;
                    ensureOfflineTooltipElement(fallback);
                } else {
                    const msg = svgOrMessage || "Grafik tidak tersedia pada mode offline (Chart.js belum dimuat).";
                    fallback.innerHTML = `<div class="chart-offline-fallback-msg">${F.escapeHtml(msg)}</div>`;
                }
                if (fallback.style) fallback.style.display = "flex";
            }
        }
        if (canvas.style) canvas.style.display = "none";
    }

    function hideChartOfflineFallback(canvas) {
        if (!canvas) return;
        if (canvas.style) canvas.style.display = "";
        const parent = canvas.parentNode;
        if (parent && typeof parent.querySelector === "function") {
            const fallback = parent.querySelector(".chart-offline-fallback");
            if (fallback && fallback.style) {
                fallback.style.display = "none";
            }
        }
    }

    function setupOfflineSvgInteractions() {
        if (typeof document === "undefined" || typeof document.addEventListener !== "function") return;
        if (document._offlineSvgDelegatedBound) return;
        document._offlineSvgDelegatedBound = true;

        const hideTooltipInFallback = (fallback) => {
            if (!fallback || typeof fallback.querySelector !== "function") return;
            const tipEl = fallback.querySelector(".offline-svg-tooltip");
            if (tipEl && tipEl.classList) {
                tipEl.classList.remove("is-visible");
                tipEl.classList.add("is-hidden");
            }
        };

        const positionTooltip = (fallback, target, clientX, clientY) => {
            const tipText = target && typeof target.getAttribute === "function" ? target.getAttribute("data-tooltip") : "";
            if (!tipText) {
                hideTooltipInFallback(fallback);
                return;
            }
            const tipEl = ensureOfflineTooltipElement(fallback);
            if (!tipEl) return;
            tipEl.textContent = tipText;
            if (tipEl.classList) {
                tipEl.classList.remove("is-hidden");
                tipEl.classList.add("is-visible");
            }
            if (typeof fallback.getBoundingClientRect === "function" && tipEl.style) {
                const fbRect = fallback.getBoundingClientRect();
                let relX = Number.isFinite(clientX) ? clientX - fbRect.left : fbRect.width / 2;
                let relY = Number.isFinite(clientY) ? clientY - fbRect.top : 24;
                if (!Number.isFinite(clientX) && typeof target.getBoundingClientRect === "function") {
                    const tRect = target.getBoundingClientRect();
                    relX = (tRect.left + tRect.width / 2) - fbRect.left;
                    relY = tRect.top - fbRect.top;
                }
                const clampedX = Math.max(16, Math.min(Math.max(16, fbRect.width - 16), relX));
                const clampedY = Math.max(12, Math.min(Math.max(12, fbRect.height - 20), relY - 12));
                tipEl.style.left = `${Math.round(clampedX)}px`;
                tipEl.style.top = `${Math.round(clampedY)}px`;
            }
        };

        const handlePointer = (e) => {
            if (!e || !e.target || typeof e.target.closest !== "function") return;
            const hit = e.target.closest(".chart-offline-fallback [data-tooltip]");
            const fallback = e.target.closest(".chart-offline-fallback");
            if (!fallback) return;
            if (!hit) {
                hideTooltipInFallback(fallback);
                return;
            }
            positionTooltip(fallback, hit, e.clientX, e.clientY);
        };

        document.addEventListener("pointerover", handlePointer);
        document.addEventListener("pointermove", handlePointer);
        document.addEventListener("pointerout", (e) => {
            if (!e || !e.target || typeof e.target.closest !== "function") return;
            const fallback = e.target.closest(".chart-offline-fallback");
            if (!fallback) return;
            const related = e.relatedTarget && typeof e.relatedTarget.closest === "function"
                ? e.relatedTarget.closest(".chart-offline-fallback [data-tooltip]")
                : null;
            if (!related) hideTooltipInFallback(fallback);
        });

        const handleInspectActivate = (e) => {
            if (!e || !e.target || typeof e.target.closest !== "function") return;
            const fallback = e.target.closest(".chart-offline-fallback");
            if (!fallback) return;

            const actTarget = e.target.closest("[data-activity-id]");
            if (actTarget) {
                const actId = actTarget.getAttribute("data-activity-id");
                if (actId && typeof AppRenderers !== "undefined" && AppRenderers.openActivityModal) {
                    AppRenderers.openActivityModal(actId);
                    return;
                }
            }
            const sleepTarget = e.target.closest("[data-sleep-date]");
            if (sleepTarget) {
                const dt = sleepTarget.getAttribute("data-sleep-date");
                if (dt) {
                    AppState.selectedSleepDate = dt;
                    const match = AppState.sleepArchHistoryCache.find(d => d && d.calendar_date === dt);
                    const selEl = document.getElementById("sleepNightSelect");
                    if (selEl) selEl.value = dt;
                    if (match && typeof AppRenderers !== "undefined" && AppRenderers.updateSleepInspector) {
                        AppRenderers.updateSleepInspector(match);
                    }
                    positionTooltip(fallback, sleepTarget, e.clientX, e.clientY);
                    return;
                }
            }
            const hit = e.target.closest("[data-tooltip]");
            if (hit) {
                positionTooltip(fallback, hit, e.clientX, e.clientY);
            }
        };

        document.addEventListener("click", handleInspectActivate);
        document.addEventListener("keydown", (e) => {
            if (!e || (e.key !== "Enter" && e.key !== " ")) return;
            if (!e.target || typeof e.target.closest !== "function") return;
            if (e.target.closest(".chart-offline-fallback [data-activity-id], .chart-offline-fallback [data-sleep-date]")) {
                if (typeof e.preventDefault === "function") e.preventDefault();
                handleInspectActivate(e);
            }
        });
    }

    function createVerticalGradient(ctx, canvas, topColor, bottomColor, fallbackColor) {
        if (ctx && typeof ctx.createLinearGradient === "function") {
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
        const safeHist = Array.isArray(history) ? history : [];
        if (typeof Chart === "undefined") {
            if (AppState.charts.stepsChart) { AppState.charts.stepsChart.destroy(); AppState.charts.stepsChart = null; }
            showChartOfflineFallback(canvas, buildStepsOfflineSvg(safeHist));
            return;
        }
        hideChartOfflineFallback(canvas);
        const pal = getThemePalette();
        const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : canvas;
        const labels = safeHist.map(d => F.formatDateLabel(d.calendar_date));
        // Preserve null gaps instead of plotting phantom 0
        const stepsData = safeHist.map(d => (d && d.total_steps !== null && d.total_steps !== undefined && Number.isFinite(Number(d.total_steps))) ? Number(d.total_steps) : null);
        const goalData = safeHist.map(d => {
            const g = F.firstFiniteNumber(d && d.step_goal);
            return (g !== null && g > 0) ? g : F.DEFAULT_STEP_GOAL;
        });
        const calorieData = safeHist.map(d => (d && d.active_calories !== null && d.active_calories !== undefined && Number.isFinite(Number(d.active_calories))) ? Number(d.active_calories) : null);
        const stepBarColors = stepsData.map((s, idx) => (s !== null && s >= goalData[idx]) ? pal.pine : pal.pineSoft);

        const compact = isCompactViewport();
        const xTicks = compact
            ? { maxTicksLimit: 6, maxRotation: 0, autoSkip: true, font: { size: 10 }, color: pal.textSecondary }
            : { color: pal.textSecondary };
        const yTicks = compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary };
        const legendLabels = compact
            ? { boxWidth: 10, font: { size: 10 }, color: pal.textSecondary }
            : { boxWidth: 12, font: { size: 11 }, color: pal.textSecondary };

        if (AppState.charts.stepsChart) AppState.charts.stepsChart.destroy();

        AppState.charts.stepsChart = new Chart(ctx, {
            type: "bar",
            data: {
                labels,
                datasets: [
                    {
                        label: "Langkah Harian",
                        data: stepsData,
                        backgroundColor: stepBarColors,
                        hoverBackgroundColor: pal.pineHover,
                        borderRadius: 6,
                        yAxisID: "y",
                        order: 2
                    },
                    {
                        label: "Target Langkah",
                        data: goalData,
                        type: "line",
                        borderColor: pal.isDark ? pal.fjord : "#256f91",
                        borderWidth: 2,
                        borderDash: [5, 5],
                        pointRadius: 0,
                        fill: false,
                        yAxisID: "y",
                        order: 1
                    },
                    {
                        label: "Kalori Aktif (kkal)",
                        data: calorieData,
                        type: "line",
                        borderColor: pal.isDark ? pal.ochre : "#b56b0d",
                        borderWidth: 2,
                        pointRadius: 2,
                        spanGaps: true,
                        yAxisID: "y1",
                        order: 3
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                plugins: {
                    legend: { position: "top", labels: legendLabels },
                    tooltip: { ...pal.tooltip }
                },
                scales: {
                    x: { grid: { display: false }, ticks: xTicks },
                    y: { type: "linear", display: true, position: "left", grid: { color: pal.gridColor }, ticks: yTicks },
                    y1: { type: "linear", display: true, position: "right", grid: { drawOnChartArea: false }, ticks: yTicks }
                }
            }
        });
    }

    function renderBodyBatteryChart(history) {
        const canvas = document.getElementById("bodyBatteryChart");
        if (!canvas) return;
        const safeHist = Array.isArray(history) ? history : [];
        if (typeof Chart === "undefined") {
            if (AppState.charts.bodyBatteryChart) { AppState.charts.bodyBatteryChart.destroy(); AppState.charts.bodyBatteryChart = null; }
            showChartOfflineFallback(canvas, buildBodyBatteryOfflineSvg(safeHist, AppState.bodyBatteryMode));
            return;
        }
        hideChartOfflineFallback(canvas);
        const pal = getThemePalette();
        const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : canvas;
        const labels = safeHist.map(d => F.formatDateLabel(d.calendar_date));
        const compact = isCompactViewport();
        const xTicks = compact
            ? { maxTicksLimit: 6, maxRotation: 0, autoSkip: true, font: { size: 10 }, color: pal.textSecondary }
            : { color: pal.textSecondary };
        const yTicks = compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary };
        const legendLabels = compact
            ? { boxWidth: 10, font: { size: 10 }, color: pal.textSecondary }
            : { boxWidth: 12, color: pal.textSecondary };

        if (AppState.charts.bodyBatteryChart) AppState.charts.bodyBatteryChart.destroy();

        if (AppState.bodyBatteryMode === "balance") {
            const chargedData = safeHist.map(d => d.body_battery_charged != null ? Number(d.body_battery_charged) : null);
            const drainedData = safeHist.map(d => d.body_battery_drained != null ? -Math.abs(Number(d.body_battery_drained)) : null);
            const netData = safeHist.map((_, idx) => (chargedData[idx] == null && drainedData[idx] == null)
                ? null
                : (chargedData[idx] || 0) + (drainedData[idx] || 0));

            AppState.charts.bodyBatteryChart = new Chart(ctx, {
                type: "bar",
                data: {
                    labels,
                    datasets: [
                        {
                            label: "Charged (+)",
                            data: chargedData,
                            backgroundColor: pal.isDark ? "rgba(34, 211, 124, 0.78)" : "rgba(31, 122, 88, 0.78)",
                            hoverBackgroundColor: pal.pine,
                            borderRadius: 4,
                            order: 2
                        },
                        {
                            label: "Drained (-)",
                            data: drainedData,
                            backgroundColor: pal.oxbloodSoft,
                            hoverBackgroundColor: pal.oxblood,
                            borderRadius: 4,
                            order: 3
                        },
                        {
                            label: "Net Balance",
                            data: netData,
                            type: "line",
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
                    interaction: { mode: "index", intersect: false },
                    plugins: {
                        legend: { position: "top", labels: legendLabels },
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

        const bbMaxData = safeHist.map(d => d.body_battery_max != null ? Number(d.body_battery_max) : null);
        const stressData = safeHist.map(d => d.avg_stress != null ? Number(d.avg_stress) : null);
        const bbFill = createVerticalGradient(ctx, canvas, pal.terracottaGradTop, pal.terracottaGradBottom, pal.terracottaFill);

        AppState.charts.bodyBatteryChart = new Chart(ctx, {
            type: "line",
            data: {
                labels,
                datasets: [
                    {
                        label: "Body Battery (Peak Pagi)",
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
                        label: "Tingkat Stres Harian",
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
                interaction: { mode: "index", intersect: false },
                plugins: {
                    legend: { position: "top", labels: legendLabels },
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
        const safeHist = Array.isArray(history) ? history : [];
        if (typeof Chart === "undefined") {
            if (AppState.charts.sleepChart) { AppState.charts.sleepChart.destroy(); AppState.charts.sleepChart = null; }
            showChartOfflineFallback(canvas, buildSleepOfflineSvg(safeHist));
            return;
        }
        hideChartOfflineFallback(canvas);
        const pal = getThemePalette();
        const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : canvas;
        const labels = safeHist.map(d => F.formatDateLabel(d.calendar_date));
        const scores = safeHist.map(d => d.sleep_score != null ? Number(d.sleep_score) : null);
        const durations = safeHist.map(d => {
            const m = F.resolveSleepMetrics(d);
            return (m.hasData && !m.conflict && m.actualSec !== null && m.actualSec >= 0)
                ? Number((m.actualSec / 3600).toFixed(2))
                : null;
        });
        const compact = isCompactViewport();
        const xTicks = compact
            ? { maxTicksLimit: 6, maxRotation: 0, autoSkip: true, font: { size: 10 }, color: pal.textSecondary }
            : { color: pal.textSecondary };
        const yTicks = compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary };
        const legendLabels = compact
            ? { boxWidth: 10, font: { size: 10 }, color: pal.textSecondary }
            : { boxWidth: 12, color: pal.textSecondary };

        if (AppState.charts.sleepChart) AppState.charts.sleepChart.destroy();

        AppState.charts.sleepChart = new Chart(ctx, {
            type: "bar",
            data: {
                labels,
                datasets: [
                    {
                        label: "Skor Tidur (0-100)",
                        data: scores,
                        backgroundColor: pal.fjordSoft,
                        hoverBackgroundColor: pal.fjord,
                        borderRadius: 6,
                        yAxisID: "y"
                    },
                    {
                        label: "Durasi Tidur (Jam)",
                        data: durations,
                        type: "line",
                        borderColor: pal.isDark ? pal.terracotta : "#c24d23",
                        borderWidth: 2,
                        pointRadius: 3,
                        spanGaps: true,
                        yAxisID: "y1"
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                plugins: {
                    legend: { position: "top", labels: legendLabels },
                    tooltip: { ...pal.tooltip }
                },
                scales: {
                    x: { grid: { display: false }, ticks: xTicks },
                    y: { min: 0, max: 100, position: "left", grid: { color: pal.gridColor }, ticks: yTicks },
                    y1: { min: 0, max: 12, position: "right", grid: { drawOnChartArea: false }, ticks: yTicks }
                }
            }
        });
    }

    function renderRHRChart(history) {
        const canvas = document.getElementById("rhrChart");
        if (!canvas) return;
        const safeHist = Array.isArray(history) ? history : [];
        if (typeof Chart === "undefined") {
            if (AppState.charts.rhrChart) { AppState.charts.rhrChart.destroy(); AppState.charts.rhrChart = null; }
            showChartOfflineFallback(canvas, buildRhrOfflineSvg(safeHist));
            return;
        }
        hideChartOfflineFallback(canvas);
        const pal = getThemePalette();
        const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : canvas;
        const labels = safeHist.map(d => F.formatDateLabel(d.calendar_date));
        const rhrData = safeHist.map(d => d.resting_hr != null ? Number(d.resting_hr) : null);
        const rhrFill = createVerticalGradient(
            ctx,
            canvas,
            pal.oxbloodGradTop,
            pal.oxbloodGradBottom,
            pal.isDark ? "rgba(255, 117, 133, 0.12)" : "rgba(201, 42, 62, 0.10)"
        );
        const compact = isCompactViewport();
        const xTicks = compact
            ? { maxTicksLimit: 6, maxRotation: 0, autoSkip: true, font: { size: 10 }, color: pal.textSecondary }
            : { color: pal.textSecondary };
        const yTicks = compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary };
        const legendLabels = compact
            ? { boxWidth: 10, font: { size: 10 }, color: pal.textSecondary }
            : { boxWidth: 12, color: pal.textSecondary };

        if (AppState.charts.rhrChart) AppState.charts.rhrChart.destroy();

        AppState.charts.rhrChart = new Chart(ctx, {
            type: "line",
            data: {
                labels,
                datasets: [
                    {
                        label: "Resting Heart Rate (BPM)",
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
                    legend: { position: "top", labels: legendLabels },
                    tooltip: { ...pal.tooltip }
                },
                scales: {
                    x: { grid: { display: false }, ticks: xTicks },
                    y: { suggestedMin: 45, suggestedMax: 65, grid: { color: pal.gridColor }, ticks: yTicks }
                }
            }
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

    function updateRecoveryInsightCard(history) {
        if (!history || !Array.isArray(history)) return;

        const validDays = history.filter(
            d => d && d.sleep_score !== null && d.sleep_score !== undefined &&
                 d.body_battery_max !== null && d.body_battery_max !== undefined
        );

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
            windowElem.textContent = `Analisis ${history.length} Hari`;
        }

        if (validDays.length === 0) {
            if (badgeElem) badgeElem.textContent = "Data Belum Lengkap";
            if (headlineElem) headlineElem.textContent = "Menunggu Sinkronisasi Data Tidur & Pemulihan";
            if (narrativeElem) narrativeElem.textContent = "Data pemulihan belum cukup untuk menganalisis korelasi fisiologis. Kenakan Garmin saat tidur untuk mencatat metrik.";
            if (avgSleepElem) avgSleepElem.textContent = "--";
            if (avgSleepScoreElem) avgSleepScoreElem.textContent = "Skor --";
            if (avgBBElem) avgBBElem.textContent = "--";
            if (deltaBBElem) deltaBBElem.textContent = "--";
            if (avgRHRElem) avgRHRElem.textContent = "--";
            if (deltaRHRElem) deltaRHRElem.textContent = "--";
            return;
        }

        const sleepScores = validDays.map(d => Number(d.sleep_score));
        const bbPeaks = validDays.map(d => Number(d.body_battery_max));
        const sleepHoursList = [];
        const dayPairs = [];

        validDays.forEach(d => {
            const sm = F.resolveSleepMetrics(d);
            const sec = (sm.hasData && !sm.conflict && sm.actualSec !== null)
                ? sm.actualSec
                : F.firstFiniteNumber(d.sleeping_seconds, d.total_sleep_sec);
            const hrs = (sec !== null && sec > 0) ? (sec / 3600) : null;
            if (hrs !== null) sleepHoursList.push(hrs);
            dayPairs.push({ d, hrs, bb: Number(d.body_battery_max), rhr: F.firstFiniteNumber(d.resting_hr) });
        });
        const rhrs = dayPairs.map(p => p.rhr).filter(v => v !== null && v > 0);

        const r = calculatePearsonCorrelation(sleepScores, bbPeaks);
        const rFormatted = (r >= 0 ? "+" : "") + F.fmtDecimal(r, 2);

        if (badgeElem) {
            if (validDays.length < 10) {
                badgeElem.textContent = `Tren Akut (r = ${rFormatted})`;
            } else if (r >= 0.35) {
                badgeElem.textContent = `Korelasi Positif Terbukti (r = ${rFormatted})`;
            } else if (r >= 0.15) {
                badgeElem.textContent = `Korelasi Positif Moderat (r = ${rFormatted})`;
            } else if (r > -0.15) {
                badgeElem.textContent = `Korelasi Netral (r = ${rFormatted})`;
            } else {
                badgeElem.textContent = `Tren Berkebalikan Sementara (r = ${rFormatted})`;
            }
        }

        const avgHours = sleepHoursList.length > 0
            ? sleepHoursList.reduce((s, h) => s + h, 0) / sleepHoursList.length
            : null;
        const avgScore = Math.round(sleepScores.reduce((s, v) => s + v, 0) / sleepScores.length);
        const avgBB = bbPeaks.reduce((s, b) => s + b, 0) / bbPeaks.length;
        const avgRHR = rhrs.length > 0 ? Math.round(rhrs.reduce((s, hr) => s + hr, 0) / rhrs.length) : null;

        // Contrast high (>=7h) vs low (<5.5h), falling back to OLS slope contrast if one bucket is empty
        const highSleepDays = dayPairs.filter(p => p.hrs !== null && p.hrs >= 7.0);
        const lowSleepDays = dayPairs.filter(p => p.hrs !== null && p.hrs < 5.5);

        let avgBBHigh = highSleepDays.length > 0
            ? highSleepDays.reduce((s, p) => s + p.bb, 0) / highSleepDays.length
            : null;
        let avgBBLow = lowSleepDays.length > 0
            ? lowSleepDays.reduce((s, p) => s + p.bb, 0) / lowSleepDays.length
            : null;

        // OLS slope of BB vs sleep hours (when >= 3 paired points with variance)
        const olsPairs = dayPairs.filter(p => p.hrs !== null && p.hrs > 0);
        let olsSlope = null;
        if (olsPairs.length >= 3) {
            const mx = olsPairs.reduce((s, p) => s + p.hrs, 0) / olsPairs.length;
            const my = olsPairs.reduce((s, p) => s + p.bb, 0) / olsPairs.length;
            let num = 0, den = 0;
            olsPairs.forEach(p => {
                num += (p.hrs - mx) * (p.bb - my);
                den += (p.hrs - mx) * (p.hrs - mx);
            });
            if (den > 0.05) {
                olsSlope = num / den;
                if (avgBBHigh === null) avgBBHigh = Math.max(0, Math.min(100, my + olsSlope * (7.5 - mx)));
                if (avgBBLow === null) avgBBLow = Math.max(0, Math.min(100, my + olsSlope * (5.0 - mx)));
            }
        }

        const deltaBB = (avgBBHigh !== null && avgBBLow !== null) ? Math.round(avgBBHigh - avgBBLow) : null;

        const hrsHigh = highSleepDays.map(p => p.rhr).filter(v => v !== null && v > 0);
        const hrsLow = lowSleepDays.map(p => p.rhr).filter(v => v !== null && v > 0);
        const deltaRHR = (hrsHigh.length > 0 && hrsLow.length > 0)
            ? Math.round((hrsHigh.reduce((s, v) => s + v, 0) / hrsHigh.length) - (hrsLow.reduce((s, v) => s + v, 0) / hrsLow.length))
            : null;

        let totalCharged = 0;
        let totalSleepSec = 0;
        dayPairs.forEach(p => {
            if (p.d.body_battery_charged) totalCharged += Number(p.d.body_battery_charged);
            if (p.hrs !== null) totalSleepSec += p.hrs * 3600;
        });
        const rechargeRate = totalSleepSec > 0
            ? (totalCharged / (totalSleepSec / 3600))
            : (olsSlope !== null ? Math.max(0, olsSlope) : null);

        if (headlineElem) {
            if (deltaBB !== null) {
                const deltaText = deltaBB > 0 ? `+${F.fmtInt(deltaBB)}` : F.fmtInt(deltaBB);
                headlineElem.textContent = `Tidur Berkualitas Tinggi Konsisten Mendongkrak Body Battery Pagi (${deltaText} Poin)`;
            } else {
                headlineElem.textContent = "Pemantauan Korelasi Tidur & Body Battery Pagi";
            }
        }

        if (narrativeElem) {
            const highText = avgBBHigh !== null ? F.fmtDecimal(avgBBHigh, 1) : "--";
            const lowText = avgBBLow !== null ? F.fmtDecimal(avgBBLow, 1) : "--";
            const rateText = rechargeRate !== null ? `+${F.fmtDecimal(rechargeRate, 1)}` : "--";
            if (avgBBHigh !== null && avgBBLow !== null) {
                narrativeElem.textContent = `Data menunjukkan malam dengan tidur di atas 7 jam menghasilkan puncak Body Battery rata-rata ${highText}, dibandingkan ${lowText} saat tidur di bawah 5,5 jam. Setiap 1 jam tidur berkualitas rata-rata menambah ${rateText} poin energi pemulihan.`;
            } else {
                narrativeElem.textContent = `Rata-rata puncak Body Battery pagi tercatat ${F.fmtDecimal(avgBB, 1)} dengan laju pengisian ${rateText} poin per jam tidur.`;
            }
        }

        if (avgSleepElem) avgSleepElem.textContent = avgHours !== null ? `${F.fmtDecimal(avgHours, 1)} Jam` : "--";
        if (avgSleepScoreElem) avgSleepScoreElem.textContent = `Skor ${F.fmtInt(avgScore)}`;
        if (avgBBElem) avgBBElem.textContent = F.fmtDecimal(avgBB, 1);
        if (deltaBBElem) {
            if (deltaBB !== null) {
                const deltaText = deltaBB > 0 ? `+${F.fmtInt(deltaBB)}` : F.fmtInt(deltaBB);
                deltaBBElem.textContent = `${deltaText} Poin Efek Tidur`;
            } else {
                deltaBBElem.textContent = "Sampel kontras belum cukup";
            }
        }
        if (avgRHRElem) avgRHRElem.textContent = avgRHR !== null ? `${F.fmtInt(avgRHR)} bpm` : "--";
        if (deltaRHRElem) {
            if (deltaRHR !== null) {
                const sign = deltaRHR > 0 ? "+" : "";
                deltaRHRElem.textContent = `${sign}${F.fmtInt(deltaRHR)} bpm saat Tidur >= 7j`;
            } else {
                deltaRHRElem.textContent = "Baseline RHR terpantau";
            }
        }
    }

    function renderRecoveryCorrelationChart(history) {
        const canvas = document.getElementById("recoveryCorrelationChart");
        if (!canvas) return;
        const safeHist = Array.isArray(history) ? history : [];
        if (typeof Chart === "undefined") {
            if (AppState.charts.recoveryCorrelationChart) { AppState.charts.recoveryCorrelationChart.destroy(); AppState.charts.recoveryCorrelationChart = null; }
            showChartOfflineFallback(canvas, buildCorrelationOfflineSvg(safeHist, AppState.correlationSleepMode));
            updateRecoveryInsightCard(safeHist);
            return;
        }
        hideChartOfflineFallback(canvas);
        const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : canvas;

        const labels = safeHist.map(d => F.formatDateLabel(d.calendar_date));
        const isDurationMode = AppState.correlationSleepMode === "duration";
        const sleepLabel = isDurationMode ? "Durasi Tidur (Jam)" : "Skor Tidur (0–100)";

        const sleepData = safeHist.map(d => {
            if (!d || d.sleep_score === null || d.sleep_score === undefined) return null;
            if (isDurationMode) {
                const sm = F.resolveSleepMetrics(d);
                const sec = (sm.hasData && !sm.conflict && sm.actualSec !== null)
                    ? sm.actualSec
                    : F.firstFiniteNumber(d.sleeping_seconds, d.total_sleep_sec, 0);
                return sec > 0 ? Number((sec / 3600).toFixed(1)) : null;
            }
            return Number(d.sleep_score);
        });
        const bodyBatteryData = safeHist.map(d => (d && d.body_battery_max !== null && d.body_battery_max !== undefined) ? Number(d.body_battery_max) : null);
        const rhrData = safeHist.map(d => (d && d.resting_hr !== null && d.resting_hr !== undefined) ? Number(d.resting_hr) : null);

        if (AppState.charts.recoveryCorrelationChart) {
            AppState.charts.recoveryCorrelationChart.destroy();
        }

        const pal = getThemePalette();
        const compact = isCompactViewport();
        const veryNarrow = isVeryNarrowViewport();
        const scales = {
            x: {
                grid: { color: pal.gridColor },
                ticks: compact
                    ? { maxRotation: 0, minRotation: 0, autoSkip: true, maxTicksLimit: 6, font: { size: 10 }, color: pal.textSecondary }
                    : { maxRotation: 45, minRotation: 0, autoSkip: true, maxTicksLimit: 15, color: pal.textSecondary }
            },
            y: {
                type: "linear",
                position: "left",
                min: 0,
                max: 100,
                title: {
                    display: !veryNarrow,
                    text: isDurationMode ? "Body Battery Puncak (0–100)" : "Skor Tidur & Body Battery (0–100)",
                    color: pal.textSecondary
                },
                ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
                grid: { color: pal.gridColor }
            },
            y1: {
                type: "linear",
                position: "right",
                min: 40,
                max: 70,
                title: { display: !veryNarrow, text: "Resting HR (BPM)", color: pal.oxblood },
                ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
                grid: { drawOnChartArea: false }
            }
        };

        if (isDurationMode) {
            scales.y2 = {
                type: "linear",
                position: "left",
                min: 0,
                max: 12,
                title: { display: !veryNarrow, text: "Durasi Tidur (Jam)", color: pal.fjord },
                ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
                grid: { drawOnChartArea: false }
            };
        }

        AppState.charts.recoveryCorrelationChart = new Chart(ctx, {
            data: {
                labels,
                datasets: [
                    {
                        label: sleepLabel,
                        data: sleepData,
                        type: "bar",
                        backgroundColor: pal.fjordSoft,
                        hoverBackgroundColor: pal.fjord,
                        borderRadius: 4,
                        yAxisID: isDurationMode ? "y2" : "y",
                        order: 3
                    },
                    {
                        label: "Morning Body Battery Peak",
                        data: bodyBatteryData,
                        type: "line",
                        borderColor: pal.terracotta,
                        backgroundColor: pal.terracottaFill,
                        borderWidth: 2.5,
                        tension: 0.35,
                        pointRadius: 3,
                        pointHoverRadius: 5,
                        pointBackgroundColor: pal.terracotta,
                        fill: false,
                        spanGaps: true,
                        yAxisID: "y",
                        order: 2
                    },
                    {
                        label: "Resting Heart Rate (RHR)",
                        data: rhrData,
                        type: "line",
                        borderColor: pal.oxblood,
                        borderWidth: 2,
                        borderDash: [4, 4],
                        pointRadius: 2.5,
                        pointHoverRadius: 4.5,
                        pointBackgroundColor: pal.oxblood,
                        fill: false,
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
                    legend: {
                        position: "top",
                        labels: {
                            usePointStyle: true,
                            boxWidth: 8,
                            boxHeight: 8,
                            ...(compact ? { font: { size: 10 } } : {}),
                            color: pal.textSecondary
                        }
                    },
                    tooltip: {
                        ...pal.tooltip,
                        callbacks: {
                            label: (context) => {
                                const val = context.raw;
                                if (val === null || val === undefined) return `${context.dataset.label}: --`;
                                if (context.dataset.label.includes("Resting Heart Rate")) return `Resting HR: ${F.fmtInt(val)} bpm`;
                                if (context.dataset.label.includes("Body Battery")) return `Body Battery Peak: ${F.fmtInt(val)}`;
                                if (isDurationMode) return `Durasi Tidur: ${F.fmtDecimal(val, 1)} Jam`;
                                return `Skor Tidur: ${F.fmtInt(val)}`;
                            }
                        }
                    }
                },
                scales
            }
        });

        updateRecoveryInsightCard(safeHist);
    }

    function renderSleepArchitectureChart(history) {
        const safeHist = Array.isArray(history) ? history : [];
        AppState.sleepArchHistoryCache = safeHist;
        const canvas = document.getElementById("sleepArchitectureChart");
        const select = document.getElementById("sleepNightSelect");

        const isValidNight = (d) => {
            if (!d) return false;
            const deep = Number(d.deep_sleep_sec) || 0;
            const rem = Number(d.rem_sleep_sec) || 0;
            const light = Number(d.light_sleep_sec) || 0;
            const awake = Number(d.awake_sec) || 0;
            const total = Number(d.sleeping_seconds || d.total_sleep_sec) || 0;
            return (deep + rem + light + awake) > 0 || total > 0;
        };

        const validNights = safeHist.filter(isValidNight);
        if (select) {
            if (validNights.length === 0) {
                select.innerHTML = `<option value="">-- Tidak ada data --</option>`;
            } else {
                const newestFirst = [...validNights].reverse();
                select.innerHTML = newestFirst.map(d =>
                    `<option value="${F.escapeHtml(d.calendar_date)}">${F.escapeHtml(F.formatDateIndo(d.calendar_date))}</option>`
                ).join("");

                const hasSelected = AppState.selectedSleepDate && validNights.some(d => d.calendar_date === AppState.selectedSleepDate);
                const activeNight = hasSelected
                    ? validNights.find(d => d.calendar_date === AppState.selectedSleepDate)
                    : newestFirst[0];

                if (activeNight) {
                    AppState.selectedSleepDate = activeNight.calendar_date;
                    select.value = activeNight.calendar_date;
                    if (typeof AppRenderers !== "undefined" && AppRenderers.updateSleepInspector) {
                        AppRenderers.updateSleepInspector(activeNight);
                    }
                }
            }
        } else if (validNights.length > 0 && typeof AppRenderers !== "undefined" && AppRenderers.updateSleepInspector) {
            AppRenderers.updateSleepInspector(validNights[validNights.length - 1]);
        }

        if (validNights.length === 0 && typeof AppRenderers !== "undefined" && AppRenderers.updateSleepInspector) {
            AppRenderers.updateSleepInspector(null);
        }

        if (!canvas) return;
        if (typeof Chart === "undefined") {
            if (AppState.charts.sleepArchitectureChart) { AppState.charts.sleepArchitectureChart.destroy(); AppState.charts.sleepArchitectureChart = null; }
            showChartOfflineFallback(canvas, buildSleepArchOfflineSvg(safeHist));
            return;
        }
        hideChartOfflineFallback(canvas);

        const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : canvas;
        const labels = safeHist.map(d => F.formatDateLabel(d.calendar_date));
        const toHours = (val) => (val !== null && val !== undefined && !isNaN(Number(val)) && Number(val) > 0)
            ? Number((Number(val) / 3600).toFixed(2))
            : 0;

        const pal = getThemePalette();
        const compact = isCompactViewport();
        const veryNarrow = isVeryNarrowViewport();
        if (AppState.charts.sleepArchitectureChart) AppState.charts.sleepArchitectureChart.destroy();

        AppState.charts.sleepArchitectureChart = new Chart(ctx, {
            type: "bar",
            data: {
                labels,
                datasets: [
                    { label: "Deep (Jam)", data: safeHist.map(d => toHours(d.deep_sleep_sec)), backgroundColor: pal.sleepDeep, borderRadius: 3 },
                    { label: "REM (Jam)", data: safeHist.map(d => toHours(d.rem_sleep_sec)), backgroundColor: pal.sleepRem, borderRadius: 3 },
                    { label: "Light (Jam)", data: safeHist.map(d => toHours(d.light_sleep_sec)), backgroundColor: pal.lightSleep, borderRadius: 3 },
                    { label: "Awake (Jam)", data: safeHist.map(d => toHours(d.awake_sec)), backgroundColor: pal.sleepAwake, borderRadius: 3 }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                onClick: (_, elements) => {
                    if (elements && elements.length > 0) {
                        const clickedDay = AppState.sleepArchHistoryCache[elements[0].index];
                        if (clickedDay && isValidNight(clickedDay)) {
                            AppState.selectedSleepDate = clickedDay.calendar_date;
                            const selEl = document.getElementById("sleepNightSelect");
                            if (selEl) selEl.value = clickedDay.calendar_date;
                            if (typeof AppRenderers !== "undefined" && AppRenderers.updateSleepInspector) {
                                AppRenderers.updateSleepInspector(clickedDay);
                            }
                        }
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        ...pal.tooltip,
                        callbacks: {
                            label: (context) => `${context.dataset.label}: ${F.fmtDecimal(Number(context.raw) || 0, 2)} jam`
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
                        title: { display: !veryNarrow, text: "Jam", color: pal.textSecondary },
                        ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
                        grid: { color: pal.gridColor }
                    }
                }
            }
        });
    }

    function renderSleepDebtChart(rows14) {
        const canvas = document.getElementById("sleepDebtChart");
        if (!canvas) return;
        const rows = Array.isArray(rows14) ? rows14 : [];
        if (typeof Chart === "undefined") {
            if (AppState.charts.sleepDebtChart) { AppState.charts.sleepDebtChart.destroy(); AppState.charts.sleepDebtChart = null; }
            showChartOfflineFallback(canvas, buildSleepDebtOfflineSvg(rows));
            return;
        }
        hideChartOfflineFallback(canvas);

        const pal = getThemePalette();
        const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : canvas;
        const labels = rows.map(r => F.formatDateLabel(r.calendar_date));
        const balanceData = rows.map(r => {
            if (r.sleepActualMin === null || r.sleepActualMin === undefined) return null;
            const baseline = (r.sleepNeededLastNightMin !== null && r.sleepNeededLastNightMin !== undefined && r.sleepNeededLastNightMin > 0)
                ? Number(r.sleepNeededLastNightMin)
                : 450;
            return Math.round(Number(r.sleepActualMin) - baseline);
        });
        const neutralBar = pal.isDark ? "rgba(235, 241, 245, 0.08)" : "rgba(25,33,28,0.08)";
        const posBar = pal.isDark ? "rgba(34, 211, 124, 0.78)" : "rgba(19, 94, 66, 0.78)";
        const negBar = pal.isDark ? "rgba(255, 117, 133, 0.78)" : "rgba(166, 31, 49, 0.78)";
        const barColors = balanceData.map(v => v === null ? neutralBar : (v >= 0 ? posBar : negBar));
        const debtData = rows.map(r => r.sleepDebtMin !== null && r.sleepDebtMin !== undefined ? Math.round(r.sleepDebtMin) : 0);

        const compact = isCompactViewport();
        const veryNarrow = isVeryNarrowViewport();
        if (AppState.charts.sleepDebtChart) AppState.charts.sleepDebtChart.destroy();

        AppState.charts.sleepDebtChart = new Chart(ctx, {
            type: "bar",
            data: {
                labels,
                datasets: [
                    {
                        label: "Surplus / Defisit Malam (mnt vs Target)",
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

    function renderStrainRecoveryChart(rows, pairs) {
        const canvas = document.getElementById("strainRecoveryChart");
        if (!canvas) return;
        const safeRows = Array.isArray(rows) ? rows : [];
        const safePairs = Array.isArray(pairs) ? pairs : [];
        if (typeof Chart === "undefined") {
            if (AppState.charts.strainRecoveryChart) { AppState.charts.strainRecoveryChart.destroy(); AppState.charts.strainRecoveryChart = null; }
            showChartOfflineFallback(canvas, buildStrainRecoveryOfflineSvg(safeRows, safePairs, AppState.strainRecoveryMode));
            return;
        }
        hideChartOfflineFallback(canvas);

        const pal = getThemePalette();
        const compact = isCompactViewport();
        const veryNarrow = isVeryNarrowViewport();
        const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : canvas;
        if (AppState.charts.strainRecoveryChart) AppState.charts.strainRecoveryChart.destroy();

        if (AppState.strainRecoveryMode === "quadrant") {
            const scatterPts = safePairs.map(p => ({
                x: Number(p.strain),
                y: Number(p.nextRecovery),
                strainDate: p.strainDate,
                recoveryDate: p.recoveryDate
            }));
            const ptColors = scatterPts.map(p => p.y >= 67 ? pal.pine : (p.y >= 34 ? pal.ochre : pal.oxblood));

            AppState.charts.strainRecoveryChart = new Chart(ctx, {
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
                                    return `${raw.strainDate || "--"} Strain ${F.fmtDecimal(raw.x || 0, 1)} -> ${raw.recoveryDate || "--"} Recovery ${F.fmtInt(raw.y || 0)}%`;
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

        const labels = safeRows.map(r => F.formatDateLabel(r.calendar_date));
        const strainData = safeRows.map(r => r.dayStrain);
        const recoveryData = safeRows.map(r => r.recoveryScore);
        const optMinData = safeRows.map(r => r.optimalRange ? r.optimalRange.min : null);
        const optMaxData = safeRows.map(r => r.optimalRange ? r.optimalRange.max : null);

        AppState.charts.strainRecoveryChart = new Chart(ctx, {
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

    function renderTrainingLoadScatterChart(activities) {
        const canvas = document.getElementById("trainingLoadScatterChart");
        if (!canvas) return;
        const safeActs = Array.isArray(activities) ? activities : [];
        if (typeof Chart === "undefined") {
            if (AppState.charts.trainingLoadScatterChart) { AppState.charts.trainingLoadScatterChart.destroy(); AppState.charts.trainingLoadScatterChart = null; }
            showChartOfflineFallback(canvas, buildTrainingLoadScatterOfflineSvg(safeActs));
            return;
        }
        hideChartOfflineFallback(canvas);
        const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : canvas;

        const pal = getThemePalette();
        const grouped = new Map();
        safeActs.forEach(a => {
            if (!a || (a.aerobic_training_effect == null && a.anaerobic_training_effect == null)) return;
            const typeKey = a.activity_type || "other";
            if (!grouped.has(typeKey)) grouped.set(typeKey, []);
            grouped.get(typeKey).push({
                x: Number(a.aerobic_training_effect) || 0,
                y: Number(a.anaerobic_training_effect) || 0,
                activityId: a.activity_id,
                activityName: a.activity_name || (ACTIVITY_TYPE_LABELS[typeKey] || typeKey),
                dateStr: F.formatDateIndo(a.calendar_date || (a.start_time_local ? String(a.start_time_local).slice(0, 10) : ""))
            });
        });

        const datasets = Array.from(grouped.entries()).map(([typeKey, pts]) => ({
            label: ACTIVITY_TYPE_LABELS[typeKey] || typeKey,
            data: pts,
            backgroundColor: pal.sportColors[typeKey] || pal.textMuted,
            borderColor: pal.pointBorderColor,
            borderWidth: 1,
            pointRadius: 5.5,
            pointHoverRadius: 7.5
        }));

        const compact = isCompactViewport();
        const veryNarrow = isVeryNarrowViewport();
        if (AppState.charts.trainingLoadScatterChart) AppState.charts.trainingLoadScatterChart.destroy();

        AppState.charts.trainingLoadScatterChart = new Chart(ctx, {
            type: "scatter",
            data: { datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                onClick: (_, elements, chart) => {
                    if (!elements || elements.length === 0) return;
                    const el = elements[0];
                    const chartRef = chart || AppState.charts.trainingLoadScatterChart;
                    if (!chartRef || !chartRef.data || !chartRef.data.datasets) return;
                    const ds = chartRef.data.datasets[el.datasetIndex];
                    const pt = ds && ds.data ? ds.data[el.index] : null;
                    if (pt && pt.activityId !== undefined && pt.activityId !== null && typeof AppRenderers !== "undefined" && AppRenderers.openActivityModal) {
                        AppRenderers.openActivityModal(pt.activityId);
                    }
                },
                plugins: {
                    legend: { position: "top", labels: { boxWidth: 10, font: { size: compact ? 10 : 11 }, color: pal.textSecondary } },
                    tooltip: {
                        ...pal.tooltip,
                        callbacks: {
                            label: (context) => {
                                const raw = context.raw || {};
                                const aero = F.fmtDecimal(raw.x || 0, 1);
                                const anaero = F.fmtDecimal(raw.y || 0, 1);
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
                            text: veryNarrow ? "Aerobic TE" : "Aerobic Training Effect",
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
                        title: { display: !veryNarrow, text: "Anaerobic Training Effect", color: pal.textSecondary },
                        ticks: compact ? { font: { size: 10 }, color: pal.textSecondary } : { color: pal.textSecondary },
                        grid: { color: pal.gridColor }
                    }
                }
            }
        });
    }

    function resizeChartsSafely(charts) {
        const runResize = () => {
            charts.forEach(chart => {
                if (chart && typeof chart.resize === "function") {
                    try {
                        chart.resize();
                    } catch (_) {}
                }
            });
        };
        if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
            window.requestAnimationFrame(runResize);
        } else {
            runResize();
        }
    }

    return Object.freeze({
        chartDefaults,
        CHART_TOOLTIP_STYLE,
        SPORT_COLOR_MAP,
        zoneDefs,
        ACTIVITY_TYPE_LABELS,
        isCompactViewport,
        isVeryNarrowViewport,
        isWhoopDarkTheme,
        getThemePalette,
        svgSafeNum,
        svgCoord,
        buildSvgEmptyChart,
        buildOfflineSeriesAxes,
        buildStepsOfflineSvg,
        buildBodyBatteryOfflineSvg,
        buildSleepOfflineSvg,
        buildRhrOfflineSvg,
        buildCorrelationOfflineSvg,
        buildSleepArchOfflineSvg,
        buildSleepDebtOfflineSvg,
        buildStrainRecoveryOfflineSvg,
        buildTrainingLoadScatterOfflineSvg,
        showChartOfflineFallback,
        hideChartOfflineFallback,
        setupOfflineSvgInteractions,
        renderStepsChart,
        renderBodyBatteryChart,
        renderSleepChart,
        renderRHRChart,
        calculatePearsonCorrelation,
        updateRecoveryInsightCard,
        renderRecoveryCorrelationChart,
        renderSleepArchitectureChart,
        renderSleepDebtChart,
        renderStrainRecoveryChart,
        renderTrainingLoadScatterChart,
        resizeChartsSafely
    });
})();

// =============================================================================
// 4. GARMIN ANALYTICS ENGINE (Pure 5-Pillar Engine + Daily Journal Storage)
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
        { key: "spo2", label: "SpO2", unit: "%", sigmaFloor: 0.8, direction: "low_bad" },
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
        const ms = Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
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
        if (act.calendar_date && typeof act.calendar_date === "string") return act.calendar_date.slice(0, 10);
        if (act.start_time_local && typeof act.start_time_local === "string") return act.start_time_local.slice(0, 10);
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
            if (val !== null && Number.isFinite(val)) vals.push(val);
        }
        return vals;
    }

    function getCircularMinutes(localMs, gmtMs) {
        const localNum = firstFinite(localMs);
        if (localNum !== null && localNum > 0) {
            const d = new Date(localNum);
            if (Number.isFinite(d.getTime())) return d.getUTCHours() * 60 + d.getUTCMinutes();
        }
        const gmtNum = firstFinite(gmtMs);
        if (gmtNum !== null && gmtNum > 0) {
            const d = new Date(gmtNum + 7 * 3600000);
            if (Number.isFinite(d.getTime())) return d.getUTCHours() * 60 + d.getUTCMinutes();
        }
        return null;
    }

    function circularMeanMin(mins) {
        if (!Array.isArray(mins) || mins.length === 0) return null;
        let sumSin = 0, sumCos = 0, count = 0;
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
        if (!Array.isArray(x) || !Array.isArray(y) || x.length !== y.length || x.length < 3) return 0.0;
        const n = x.length;
        let sumX = 0, sumY = 0;
        for (let i = 0; i < n; i++) {
            sumX += x[i];
            sumY += y[i];
        }
        const mx = sumX / n;
        const my = sumY / n;
        let num = 0, denX = 0, denY = 0;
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
                insufficientData: true,
                insufficientReason: "Data pemulihan belum tersedia.",
                missingIndicators: ["HRV", "RHR", "Tidur"],
                availableIndicatorsCount: 0,
                totalIndicatorsCount: context.recoveryMode === "whoop_pure" ? 4 : 5,
                recoveryMode: context.recoveryMode === "whoop_pure" ? "whoop_pure" : "hybrid",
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

        // 1. HRV
        const hrvVal = firstFinite(day.hrv_overnight);
        let hrvComp = { available: false, value: null, score: null, zScore: null, baselineCount: hrvHistory.length, label: "Menunggu Export SQLite", calibrating: false };
        if (hrvVal !== null && hrvVal > 0) {
            const statusUpper = String(day.hrv_status || "").toUpperCase();
            let penalty = 0;
            if (statusUpper === "LOW" || statusUpper === "POOR") penalty = 8;
            else if (statusUpper === "UNBALANCED") penalty = 4;

            const nHrv = hrvHistory.length;
            let muHrv, sigmaHrv;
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

        // 2. RHR
        const rhrVal = firstFinite(day.resting_hr);
        let rhrComp = { available: false, value: null, score: null, zScore: null, baselineCount: rhrHistory.length, label: "Tidak Tersedia" };
        if (rhrVal !== null && rhrVal > 0) {
            const nRhr = rhrHistory.length;
            let sRhr, zRhr = null, muRhr = null, sigmaRhr = null;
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

        // 3. Sleep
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

        let sleepComp = { available: false, value: null, score: null, pendingSync: false, sourceDate: null, label: "Menunggu Data Tidur" };
        if (sleepScoreRef !== null) {
            let sSleep;
            if (sleepScoreRef === 0) sSleep = 0;
            else if (sleepScoreRef > 0 && sleepPerfPctRef !== null) sSleep = clamp(0.60 * sleepScoreRef + 0.40 * sleepPerfPctRef, 0, 100);
            else sSleep = clamp(sleepScoreRef, 0, 100);

            sleepComp = {
                available: true,
                value: sleepScoreRef,
                sleepPerfPct: sleepPerfPctRef,
                score: Math.round(sSleep),
                rawScore: sSleep,
                pendingSync: sleepPendingSync,
                sourceDate: sleepSourceDate,
                label: sleepPendingSync ? "Menunggu Data Tidur" : `Skor ${Math.round(sleepScoreRef)}`
            };
            weightedSum += wSleep * sSleep;
            availWeightSum += wSleep;
        }

        // 4. Body Battery (hybrid only)
        const bbMorning = (context.isEffectiveLatest !== false)
            ? firstFinite(day.bb_wake, day.body_battery_max, day.body_battery_latest)
            : firstFinite(day.bb_wake);
        let bbComp = { available: false, value: null, score: null, label: "Tidak Tersedia" };
        if (bbMorning !== null) {
            const sBb = clamp(bbMorning, 0, 100);
            bbComp = { available: true, value: bbMorning, score: Math.round(sBb), rawScore: sBb, label: `BB ${Math.round(bbMorning)}` };
            if (wBb > 0) {
                weightedSum += wBb * sBb;
                availWeightSum += wBb;
            }
        }

        // 5. Stress
        const stressRef = firstFinite(day.avg_sleep_stress, day.avg_stress);
        let stressComp = { available: false, value: null, score: null, label: "Tidak Tersedia" };
        if (stressRef !== null) {
            const sStress = clamp(100 - 1.25 * stressRef, 0, 100);
            stressComp = { available: true, value: stressRef, score: Math.round(sStress), rawScore: sStress, label: `Stres ${Math.round(stressRef)}` };
            weightedSum += wStress * sStress;
            availWeightSum += wStress;
        }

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

        const coreList = isWhoopPure
            ? [
                { key: "HRV", available: hrvComp.available },
                { key: "RHR", available: rhrComp.available },
                { key: "Tidur", available: sleepComp.available }
            ]
            : [
                { key: "HRV", available: hrvComp.available },
                { key: "RHR", available: rhrComp.available },
                { key: "Tidur", available: sleepComp.available },
                { key: "Body Battery", available: bbComp.available }
            ];
        const coreAvailableCount = coreList.filter(c => c.available).length;
        const missingIndicators = coreList.filter(c => !c.available).map(c => c.key);
        const totalIndicatorsCount = isWhoopPure ? 4 : 5;
        const availableIndicatorsCount =
            (hrvComp.available ? 1 : 0) +
            (rhrComp.available ? 1 : 0) +
            (sleepComp.available ? 1 : 0) +
            (!isWhoopPure && bbComp.available ? 1 : 0) +
            (stressComp.available ? 1 : 0);

        const insufficientData = coreAvailableCount < 2 || availWeightSum < 0.45;
        const insufficientReason = insufficientData
            ? `Kalibrasi: indikator utama (${missingIndicators.join(", ")}) belum lengkap.`
            : null;

        const rawFinalScore = (!insufficientData && availWeightSum > 0)
            ? (weightedSum / availWeightSum) - respPenalty
            : null;
        const score = rawFinalScore !== null ? Math.round(clamp(rawFinalScore, 0, 100)) : null;

        return {
            calendar_date: day.calendar_date || null,
            score,
            insufficientData,
            insufficientReason,
            missingIndicators,
            availableIndicatorsCount,
            totalIndicatorsCount,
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
        const mode = options.recoveryMode === "hybrid" ? "hybrid" : "whoop_pure";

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
                recoveryMode: mode,
                isEffectiveLatest: i === effectiveLatestIdx,
                priorDays: chronological.slice(Math.max(0, i - 2), i),
                sleepPerfByDate
            });
            resultsChrono.push(rec);
            if (rec.calendar_date) byDate[rec.calendar_date] = rec;
        }

        const descending = [...resultsChrono].reverse();
        const latest = effectiveLatestIdx >= 0 ? resultsChrono[effectiveLatestIdx] : (descending[0] || null);
        return { chronological: resultsChrono, descending, byDate, latest };
    }

    function resolveHrZonesProfile(hrZonesProfile) {
        const src = (hrZonesProfile && typeof hrZonesProfile === "object") ? hrZonesProfile : {};
        const d = DEFAULT_HR_ZONES;
        const maxFallback = firstFinite(src.maxHeartRateUsed, src.max_hr, d.maxHeartRateUsed);
        const hasCustomFloors = firstFinite(src.z2Floor, src.z3Floor, src.z4Floor, src.z5Floor) !== null;
        const z2Floor = clamp(
            firstFinite(src.z2Floor, !hasCustomFloors && src.max_hr ? Math.round(maxFallback * 0.60) : d.z2Floor),
            80,
            210
        );
        const z3Floor = Math.max(z2Floor + 1, firstFinite(src.z3Floor, !hasCustomFloors && src.max_hr ? Math.round(maxFallback * 0.70) : d.z3Floor));
        const z4Floor = Math.max(z3Floor + 1, firstFinite(src.z4Floor, !hasCustomFloors && src.max_hr ? Math.round(maxFallback * 0.80) : d.z4Floor));
        const z5Floor = Math.max(z4Floor + 1, firstFinite(src.z5Floor, !hasCustomFloors && src.max_hr ? Math.round(maxFallback * 0.90) : d.z5Floor));
        const maxHeartRateUsed = Math.max(z5Floor + 1, maxFallback);
        return { z2Floor, z3Floor, z4Floor, z5Floor, maxHeartRateUsed };
    }

    function computeActivitySessionStrain(act, rhrDay, hrZones) {
        if (!act || typeof act !== "object") return 0;
        const durationMin = Math.max(0, firstFinite(act.duration_sec, 0) / 60);
        if (durationMin <= 0) return 0;

        const zones = hrZones || DEFAULT_HR_ZONES;
        // Require positive total zone seconds so all-zero records fall through to avg_hr/calories/duration
        let zoneSumSec = 0;
        let wSum = 0;
        for (let z = 1; z <= 5; z++) {
            const sec = Math.max(0, firstFinite(act[`hr_zone_${z}_sec`], 0));
            zoneSumSec += sec;
            wSum += (sec / 60) * STRAIN_ZONE_WEIGHTS[z - 1];
        }
        if (zoneSumSec > 0) return wSum;

        const avgHr = firstFinite(act.avg_hr);
        if (avgHr !== null && avgHr > 0) {
            const hrMax = zones.maxHeartRateUsed;
            const rhrSafe = clamp(firstFinite(rhrDay, 55), 30, hrMax - 1);
            const hrr = clamp((avgHr - rhrSafe) / Math.max(1, hrMax - rhrSafe), 0, 1.0);
            return durationMin * (0.64 * Math.exp(1.92 * hrr)) * 0.65;
        }

        const calories = firstFinite(act.calories);
        if (calories !== null && calories > 0) return (calories / 10) * 0.8;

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

    function computeStrainWorkoutCoach(dayStrain, optimalRange, rawLoad = null, options = {}) {
        if (options && options.insufficientRecovery) {
            const missing = Array.isArray(options.missingIndicators) && options.missingIndicators.length > 0
                ? options.missingIndicators.join(", ")
                : "HRV dan Tidur";
            return {
                mode: "insufficient_data",
                deltaStrain: null,
                headline: "Kalibrasi Pemulihan",
                guidance: `Indikator pemulihan utama (${missing}) belum tersedia untuk tanggal ini sehingga pita target strain disembunyikan.`
            };
        }
        const s = firstFinite(dayStrain, 0);
        const opt = optimalRange || computeOptimalStrainRange(50, s);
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
                guidance: `Beban berada di pita optimal (${AppFormatters.fmtDecimal(opt.min, 1)}–${AppFormatters.fmtDecimal(opt.max, 1)}). Pertahankan hidrasi & tidur berkualitas.`
            };
        }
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
            headline: `Butuh +${AppFormatters.fmtDecimal(opt.min - s, 1)} Strain ke Zona Optimal`,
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

        let targetWakeMin = 360;
        if (typeof options.wakeTimeStr === "string" && /^\d{2}:\d{2}$/.test(options.wakeTimeStr)) {
            const parts = options.wakeTimeStr.split(":");
            targetWakeMin = clamp(parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10), 0, 1439);
        } else {
            const wakeMins = chrono
                .map(d => getCircularMinutes(d && d.sleep_end_local_ms, d && d.sleep_end_gmt_ms))
                .filter(v => v !== null);
            if (wakeMins.length >= 2) targetWakeMin = Math.round(circularMeanMin(wakeMins)) % 1440;
        }

        const totalInBedMin = goalSleepMin + avgAwakeBufferMin;
        const bedtimeMin = ((targetWakeMin - totalInBedMin) % 1440 + 1440) % 1440;
        const fmtTime = (m) => {
            const total = ((Math.round(m) % 1440) + 1440) % 1440;
            return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
        };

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

    function computePerformanceAssessment(analysisResult, dailyHistory = [], perfMetrics = null, windowDays = 7) {
        const win = windowDays === 30 ? 30 : 7;
        const recChrono = (analysisResult && analysisResult.recovery && Array.isArray(analysisResult.recovery.chronological))
            ? analysisResult.recovery.chronological : [];
        const strainChrono = (analysisResult && analysisResult.strainAzm && Array.isArray(analysisResult.strainAzm.chronological))
            ? analysisResult.strainAzm.chronological : [];
        const sleepChrono = (analysisResult && analysisResult.sleepCoaching && Array.isArray(analysisResult.sleepCoaching.chronological))
            ? analysisResult.sleepCoaching.chronological : [];
        const dailyChrono = sortChronological(dailyHistory);

        const recWin = recChrono.slice(-win).filter(r => r && r.score !== null);
        const strainWin = strainChrono.slice(-win).filter(r => r && firstFinite(r.dayStrain) !== null);
        const sleepWin = sleepChrono.slice(-win).filter(r => r && r.sleepPerfPct !== null);

        const recCounts = { pine: 0, ochre: 0, oxblood: 0 };
        recWin.forEach(r => {
            if (r.score >= 67) recCounts.pine++;
            else if (r.score >= 34) recCounts.ochre++;
            else recCounts.oxblood++;
        });
        const recTotal = Math.max(1, recWin.length);

        const strainCounts = { restorative: 0, moderate: 0, high: 0, all_out: 0 };
        strainWin.forEach(r => {
            const s = Number(r.dayStrain);
            if (s >= 18) strainCounts.all_out++;
            else if (s >= 14) strainCounts.high++;
            else if (s >= 10) strainCounts.moderate++;
            else strainCounts.restorative++;
        });
        const strainTotal = Math.max(1, strainWin.length);

        const avgRec = recWin.length ? round1(mean(recWin.map(r => r.score))) : null;
        const avgStrain = strainWin.length ? round1(mean(strainWin.map(r => r.dayStrain))) : null;
        const avgSleepPerf = sleepWin.length ? round1(mean(sleepWin.map(r => r.sleepPerfPct))) : null;
        const restVals = sleepWin.map(r => firstFinite(r.restorativePct)).filter(v => v !== null);
        const avgRestorative = restVals.length ? round1(mean(restVals)) : null;
        const consVals = sleepWin.map(r => firstFinite(r.sleepConsistencyPct)).filter(v => v !== null);
        const avgConsistency = consVals.length ? round1(mean(consVals)) : null;

        // Non-overlapping baseline comparison (eliminates 30d vs 28d 93% overlap)
        const rhrRecent = dailyChrono.slice(-win).map(d => firstFinite(d.resting_hr)).filter(v => v !== null && v > 0);
        const hrvRecent = dailyChrono.slice(-win).map(d => firstFinite(d.hrv_overnight)).filter(v => v !== null && v > 0);
        const priorEnd = Math.max(0, dailyChrono.length - win);
        const priorSpan = win === 30 ? 30 : 28;
        const priorStart = Math.max(0, priorEnd - priorSpan);
        const priorSlice = priorEnd > 0 ? dailyChrono.slice(priorStart, priorEnd) : [];
        const rhrBase = priorSlice.map(d => firstFinite(d.resting_hr)).filter(v => v !== null && v > 0);
        const hrvBase = priorSlice.map(d => firstFinite(d.hrv_overnight)).filter(v => v !== null && v > 0);

        const rhrDelta = (rhrRecent.length && rhrBase.length) ? round1(mean(rhrRecent) - mean(rhrBase)) : null;
        const hrvDelta = (hrvRecent.length && hrvBase.length) ? round1(mean(hrvRecent) - mean(hrvBase)) : null;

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
            sampleDays: recWin.length,
            avgRecovery: avgRec,
            avgStrain,
            avgSleepPerf,
            avgRestorative,
            avgConsistency,
            recoveryDist: {
                pine: { count: recCounts.pine, pct: Math.round((recCounts.pine / recTotal) * 100) },
                ochre: { count: recCounts.ochre, pct: Math.round((recCounts.ochre / recTotal) * 100) },
                oxblood: { count: recCounts.oxblood, pct: Math.round((recCounts.oxblood / recTotal) * 100) }
            },
            strainDist: {
                restorative: { count: strainCounts.restorative, pct: Math.round((strainCounts.restorative / strainTotal) * 100) },
                moderate: { count: strainCounts.moderate, pct: Math.round((strainCounts.moderate / strainTotal) * 100) },
                high: { count: strainCounts.high, pct: Math.round((strainCounts.high / strainTotal) * 100) },
                all_out: { count: strainCounts.all_out, pct: Math.round((strainCounts.all_out / strainTotal) * 100) }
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
            sessionLoads.push({ activity_id: act ? act.activity_id : null, load: round2(wSess) });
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

        return { min, max, targetMid: round1(targetMid), status, statusLabel, colorToken, hex };
    }

    function computeActivityAzm(act, hrZones) {
        if (!act || typeof act !== "object") return { azm: 0, path: "none" };
        const hasHrZones = [2, 3, 4, 5].some(z => firstFinite(act[`hr_zone_${z}_sec`]) !== null);
        if (hasHrZones) {
            const z2 = Math.max(0, firstFinite(act.hr_zone_2_sec, 0));
            const z3 = Math.max(0, firstFinite(act.hr_zone_3_sec, 0));
            const z4 = Math.max(0, firstFinite(act.hr_zone_4_sec, 0));
            const z5 = Math.max(0, firstFinite(act.hr_zone_5_sec, 0));
            return { azm: (z2 / 60) + 2 * ((z3 + z4 + z5) / 60), path: "A1_hr_zones" };
        }
        if (firstFinite(act.moderate_intensity_min) !== null || firstFinite(act.vigorous_intensity_min) !== null) {
            const mod = Math.max(0, firstFinite(act.moderate_intensity_min, 0));
            const vig = Math.max(0, firstFinite(act.vigorous_intensity_min, 0));
            return { azm: mod + 2 * vig, path: "A2_intensity_min" };
        }
        const avgHr = firstFinite(act.avg_hr);
        const durSec = Math.max(0, firstFinite(act.duration_sec, 0));
        if (avgHr !== null && durSec > 0) {
            if (avgHr >= hrZones.z3Floor) return { azm: 2 * (durSec / 60), path: "C_avg_hr" };
            if (avgHr >= hrZones.z2Floor) return { azm: 1 * (durSec / 60), path: "C_avg_hr" };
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
            sessions.push({ activity_id: acts[i] ? acts[i].activity_id : null, azm: Math.round(res.azm), path: res.path });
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
                if (ms >= weekStartMs && ms <= weekEndMs) currentWeekAzm += row.azmDay;
                const diffFromAnchor = Math.round((anchorMs - ms) / 86400000);
                if (diffFromAnchor >= 0 && diffFromAnchor < 7) rolling7Azm += row.azmDay;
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

    function hasValidSleepDuration(day) {
        if (!day || typeof day !== "object") return false;
        const totalSec = firstFinite(day.total_sleep_sec, 0);
        if (totalSec > 0) return true;
        const sleepingSec = firstFinite(day.sleeping_seconds, 0);
        const sleepScore = firstFinite(day.sleep_score);
        return sleepingSec >= 7200 && sleepScore !== null;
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
        const validScheduleHistory = [];
        const chronoResults = [];
        const byDate = {};

        for (let i = 0; i < chronological.length; i++) {
            const day = chronological[i];
            const dateStr = day.calendar_date || null;
            const prevDay = i > 0 ? chronological[i - 1] : null;
            const prevStrainObj = prevDay && prevDay.calendar_date ? strainByDate[prevDay.calendar_date] : null;
            const prevStrain = prevStrainObj ? firstFinite(prevStrainObj.dayStrain) : null;

            const exportedNeed = firstFinite(day.sleep_need_min);
            const sleepNeededLastNightMin = (exportedNeed !== null && exportedNeed > 0)
                ? Math.round(exportedNeed)
                : Math.round(clamp(450 + 0.35 * prevDebt + strainAdd(prevStrain), 420, 630));

            const validDuration = hasValidSleepDuration(day);
            let sleepActualMin = null;
            let sleepPerfPct = null;
            let restorativePct = null;

            const sleepResolved = AppFormatters.resolveSleepMetrics(day);
            if (validDuration && (!sleepResolved || !sleepResolved.conflict)) {
                const rawTotalSec = firstFinite(day.total_sleep_sec);
                const rawSleepSec = firstFinite(day.sleeping_seconds);
                const resolvedActual = (sleepResolved && sleepResolved.actualSec !== null && sleepResolved.actualSec > 0)
                    ? sleepResolved.actualSec
                    : ((rawTotalSec !== null && rawTotalSec > 0) ? rawTotalSec : (rawSleepSec || 0));
                const actualSec = resolvedActual;
                sleepActualMin = round1(actualSec / 60);
                const rDur = clamp((sleepActualMin / Math.max(1, sleepNeededLastNightMin)) * 100, 0, 100);

                const deepRaw = firstFinite(day.deep_sleep_sec);
                const remRaw = firstFinite(day.rem_sleep_sec);
                if (deepRaw !== null && remRaw !== null && deepRaw >= 0 && remRaw >= 0) {
                    const lightRaw = Math.max(0, firstFinite(day.light_sleep_sec, 0));
                    const denomSec = Math.max(1, actualSec > 0 ? actualSec : (deepRaw + remRaw + lightRaw));
                    restorativePct = round1(clamp(((deepRaw + remRaw) / denomSec) * 100, 0, 100));
                    const scoreRest = clamp((restorativePct / 40) * 100, 0, 100);
                    sleepPerfPct = Math.round(clamp(0.75 * rDur + 0.25 * scoreRest, 0, 100));
                } else {
                    sleepPerfPct = Math.round(rDur);
                }
            }

            let sleepDebtMin;
            let deficitMin = null;
            if (validDuration && sleepActualMin !== null) {
                deficitMin = round1(450 - sleepActualMin);
                sleepDebtMin = Math.round(clamp(0.78 * prevDebt + deficitMin, 0, 480));
            } else {
                sleepDebtMin = Math.round(0.78 * prevDebt);
            }
            prevDebt = sleepDebtMin;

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
                    if (prevRow.sleepActualMin !== null) recentDurs.push(prevRow.sleepActualMin);
                }
                if (recentDurs.length >= 2) {
                    const stdDur = safeStd(recentDurs, 0);
                    const meanDur = Math.max(1, mean(recentDurs));
                    sleepConsistencyPct = Math.round(100 - clamp((stdDur / meanDur) * 100 * 1.5, 0, 100));
                    consistencyMode = "duration_fallback";
                    consistencyLabel = "Konsistensi Durasi (Export Timestamp untuk Jadwal)";
                }
            }

            if (hasTimestamp) validScheduleHistory.push({ bedMin, wakeMin });

            const curStrainObj = dateStr ? strainByDate[dateStr] : null;
            const curStrain = curStrainObj ? firstFinite(curStrainObj.dayStrain) : null;
            const sleepNeededTonightMin = Math.round(clamp(450 + 0.35 * sleepDebtMin + strainAdd(curStrain), 420, 630));

            const row = {
                calendar_date: dateStr,
                hasValidSleepDuration: validDuration,
                sleepNeededLastNightMin,
                sleepNeededTonightMin,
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

        return { chronological: chronoResults, descending, byDate, latest, tonightNeededMin };
    }

    function extractHealthMetricValue(day, metricKey) {
        if (!day || typeof day !== "object") return null;
        if (metricKey === "rhr") { const v = firstFinite(day.resting_hr); return v !== null && v > 0 ? v : null; }
        if (metricKey === "hrv") { const v = firstFinite(day.hrv_overnight); return v !== null && v > 0 ? v : null; }
        if (metricKey === "spo2") { const v = firstFinite(day.sleep_spo2, day.avg_spo2); return v !== null && v > 0 ? v : null; }
        if (metricKey === "respiration") { const v = firstFinite(day.sleep_respiration, day.avg_respiration); return v !== null && v > 0 ? v : null; }
        if (metricKey === "sleep_stress") { const v = firstFinite(day.avg_sleep_stress, day.avg_stress); return v !== null && v >= 0 ? v : null; }
        return null;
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

            for (let s = 0; s < HEALTH_MONITOR_SPECS.length; s++) {
                const spec = HEALTH_MONITOR_SPECS[s];
                const curVal = extractHealthMetricValue(day, spec.key);
                const baselineVals = getRollingWindowValues(chronological, i, d => extractHealthMetricValue(d, spec.key), 28);

                const recent14 = [];
                for (let j = Math.max(0, i - 13); j <= i; j++) {
                    const rv = extractHealthMetricValue(chronological[j], spec.key);
                    if (rv !== null) recent14.push(rv);
                }

                let item;
                if (curVal === null) {
                    const missingReason = fieldPresentInPayload[spec.key] ? "Belum Ada Data Hari Ini" : "Menunggu Export SQLite";
                    item = {
                        key: spec.key, label: spec.label, unit: spec.unit,
                        value: null, baselineMean: null, baselineStd: null, bandLow: null, bandHigh: null,
                        zScore: null, historyCount: baselineVals.length, sigmaFloor: spec.sigmaFloor,
                        status: fieldPresentInPayload[spec.key] ? "missing_today" : "pending_export",
                        statusLabel: missingReason, colorToken: "--text-muted", recent14
                    };
                } else if (baselineVals.length < 5) {
                    item = {
                        key: spec.key, label: spec.label, unit: spec.unit,
                        value: round1(curVal), baselineMean: null, baselineStd: null, bandLow: null, bandHigh: null,
                        zScore: null, historyCount: baselineVals.length, sigmaFloor: spec.sigmaFloor,
                        status: "calibrating", statusLabel: `Kalibrasi (${baselineVals.length}/5 hari)`,
                        colorToken: "--accent-fjord", recent14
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
                        key: spec.key, label: spec.label, unit: spec.unit,
                        value: round1(curVal), baselineMean: round1(mu), baselineStd: round2(sigma),
                        bandLow: round1(mu - sigma), bandHigh: round1(mu + sigma),
                        zScore: round2(zScore), historyCount: baselineVals.length, sigmaFloor: spec.sigmaFloor,
                        status: evalRes.status, statusLabel: evalRes.statusLabel, colorToken: evalRes.colorToken, recent14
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
                    availableCount, okCount, warningCount, outOfRangeCount,
                    status: summaryStatus, statusLabel: summaryLabel, colorToken: summaryColorToken
                }
            };
            chronoResults.push(row);
            if (dateStr) byDate[dateStr] = row;
        }

        const descending = [...chronoResults].reverse();
        const latest = effectiveLatestIdx >= 0 ? chronoResults[effectiveLatestIdx] : (descending[0] || null);
        return { chronological: chronoResults, descending, byDate, latest };
    }

    function computeStrainRecoveryInsights(chronologicalRows, rangeDays = 30) {
        const allRows = Array.isArray(chronologicalRows) ? chronologicalRows : [];
        const sliced = rangeDays > 0 ? allRows.slice(-rangeDays) : allRows;

        const pairs = [];
        for (let i = 0; i < sliced.length - 1; i++) {
            const cur = sliced[i];
            const next = sliced[i + 1];
            if (!cur || !next) continue;
            if (cur.calendar_date && next.calendar_date) {
                if (diffCalendarDays(cur.calendar_date, next.calendar_date) !== 1) continue;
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

            if (acwr < 0.80) { acwrStatus = "undertraining"; acwrLabel = "Undertraining / Tapering"; acwrColorToken = "--accent-fjord"; }
            else if (acwr <= 1.30) { acwrStatus = "sweet_spot"; acwrLabel = "Sweet Spot Adaptasi"; acwrColorToken = "--accent-pine"; }
            else if (acwr <= 1.50) { acwrStatus = "warning"; acwrLabel = "Beban Meningkat (Waspada)"; acwrColorToken = "--accent-ochre"; }
            else { acwrStatus = "risk"; acwrLabel = "Zona Risiko Overreaching"; acwrColorToken = "--accent-oxblood"; }
        }

        return { pairs, pearsonR, acwr, acuteMean, chronicMean, acwrStatus, acwrLabel, acwrColorToken, isPartialChronic, dayCount: nDays };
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
            if (passiveHighRatioPct >= 35) { category = "high"; categoryLabel = "Stres Pasif Tinggi"; colorToken = "--accent-oxblood"; }
            else if (passiveHighRatioPct >= 18) { category = "moderate"; categoryLabel = "Stres Pasif Moderat"; colorToken = "--accent-ochre"; }

            return {
                mode: "segmented", calendar_date: safeDay.calendar_date || null, segments,
                passiveTotalSec: rest + low + medium + high, totalMeasuredSec: rest + low + medium + high + activity,
                passiveHighRatioPct, avgStress: firstFinite(safeDay.avg_stress), maxStress: firstFinite(safeDay.max_stress),
                category, categoryLabel, colorToken
            };
        }

        const avgStress = firstFinite(safeDay.avg_stress);
        const maxStress = firstFinite(safeDay.max_stress);
        let category = "unknown";
        let categoryLabel = "Belum Ada Data Stres";
        let colorToken = "--text-muted";

        if (avgStress !== null) {
            if (avgStress < 25) { category = "rest"; categoryLabel = "Rest (<25)"; colorToken = "--accent-pine"; }
            else if (avgStress <= 50) { category = "moderate"; categoryLabel = "Moderat (25-50)"; colorToken = "--accent-ochre"; }
            else { category = "high"; categoryLabel = "Tinggi (>50)"; colorToken = "--accent-oxblood"; }
        }

        const safeHist = Array.isArray(history) ? history : [];
        const recentStress = safeHist.slice(0, 14).map(d => ({
            calendar_date: d ? d.calendar_date : null,
            avg_stress: d ? firstFinite(d.avg_stress) : null,
            max_stress: d ? firstFinite(d.max_stress) : null
        })).reverse();

        return {
            mode: "summary", calendar_date: safeDay.calendar_date || null, segments: [],
            passiveHighRatioPct: null, avgStress, maxStress, category, categoryLabel, colorToken, recentTrend: recentStress
        };
    }

    function isValidDateKey(dateStr) {
        return typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
    }

    function normalizeJournalEntry(raw) {
        if (!raw || typeof raw !== "object") return null;
        let energyRating = null;
        if (raw.energy_rating !== null && raw.energy_rating !== undefined && raw.energy_rating !== "") {
            const parsed = Number(raw.energy_rating);
            if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 5) energyRating = parsed;
            else if (Number.isFinite(parsed)) {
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
            if (t && !seen.has(t)) { seen.add(t); tags.push(t); }
        }
        for (let i = 0; i < rawCustomTags.length; i++) {
            if (tags.length + customTags.length >= 30) break;
            const ct = typeof rawCustomTags[i] === "string" ? rawCustomTags[i].trim().slice(0, 64) : "";
            if (ct && !seen.has(ct)) { seen.add(ct); customTags.push(ct); }
        }
        return { tags, custom_tags: customTags, energy_rating: energyRating, note: noteStr };
    }

    function createEmptyJournalStore() {
        return { version: 1, updated_at: null, entries: {} };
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
            if (norm) sanitizedEntries[dt] = norm;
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
        } catch (_) {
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
        } catch (_) {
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
        const store = storeOverride
            ? (validateJournalPayload(storeOverride).store || createEmptyJournalStore())
            : readJournalStore();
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
            } catch (_) {
                return { ok: false, error: "JSON tidak dapat diparsing." };
            }
        }
        const checked = validateJournalPayload(parsed);
        if (!checked.valid) return { ok: false, error: checked.error };

        const current = mode === "replace" ? createEmptyJournalStore() : readJournalStore();
        const mergedEntries = { ...(current.entries || {}), ...(checked.store.entries || {}) };
        const nextStore = { version: 1, updated_at: new Date().toISOString(), entries: mergedEntries };
        let persisted = true;
        if (persist) persisted = writeJournalStore(nextStore);
        return {
            ok: true,
            persisted,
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
            if (chrono[i] && chrono[i].calendar_date) dayByDate[chrono[i].calendar_date] = chrono[i];
        }

        const journalDates = Object.keys(rawEntries || {}).filter(dt => isValidDateKey(dt) && rawEntries[dt] && typeof rawEntries[dt] === "object").sort();
        const presetLabelMap = Object.create(null);
        for (let i = 0; i < JOURNAL_PRESET_TAGS.length; i++) presetLabelMap[JOURNAL_PRESET_TAGS[i].id] = JOURNAL_PRESET_TAGS[i].label;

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
            const withRec = [], withoutRec = [], withSleep = [], withoutSleep = [];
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
                    if (hasTag) withRec.push(nextRec); else withoutRec.push(nextRec);
                }
                const nextDay = dayByDate[nextDt];
                const nextSleep = nextDay ? firstFinite(nextDay.sleep_score) : null;
                if (nextSleep !== null) {
                    if (hasTag) withSleep.push(nextSleep); else withoutSleep.push(nextSleep);
                }
            }

            const nWith = withRec.length;
            const nWithout = withoutRec.length;
            const eligibleRecovery = nWith >= 5 && nWithout >= 5;
            const deltaRecovery = eligibleRecovery ? round1(mean(withRec) - mean(withoutRec)) : null;

            const nWithSleep = withSleep.length;
            const nWithoutSleep = withoutSleep.length;
            const eligibleSleep = nWithSleep >= 5 && nWithoutSleep >= 5;
            const deltaSleep = eligibleSleep ? round1(mean(withSleep) - mean(withoutSleep)) : null;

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
            if (a.eligible && b.eligible) return Math.abs(b.deltaRecovery || 0) - Math.abs(a.deltaRecovery || 0);
            return b.totalUses - a.totalUses;
        });

        return {
            impacts,
            eligibleCount: impacts.filter(x => x.eligible).length,
            totalTags: impacts.length,
            journaledDatesCount: journalDates.length
        };
    }

    function analyzeAll(data, journalInput = null, options = {}) {
        const safeData = (data && typeof data === "object") ? data : {};
        const dailyHistory = Array.isArray(safeData.daily_history) ? safeData.daily_history : [];
        const activities = Array.isArray(safeData.activities) ? safeData.activities : [];
        const hrZonesProfile = safeData.hr_zones_profile || options.hrZonesProfile || null;
        const rangeDays = firstFinite(options.rangeDays, 30);
        // Align default recoveryMode with UI ("whoop_pure")
        const recoveryMode = options.recoveryMode === "hybrid" ? "hybrid" : "whoop_pure";

        const strainAzm = computeStrainAndAzmHistory(dailyHistory, activities, hrZonesProfile);
        const sleepCoaching = computeSleepCoaching(dailyHistory, strainAzm.byDate);
        const recovery = computeRecoveryHistory(dailyHistory, {
            sleepCoachingByDate: sleepCoaching.byDate,
            recoveryMode
        });

        for (let i = 0; i < strainAzm.chronological.length; i++) {
            const row = strainAzm.chronological[i];
            const recObj = row.calendar_date ? recovery.byDate[row.calendar_date] : null;
            row.optimalRange = computeOptimalStrainRange(recObj ? recObj.score : null, row.dayStrain);
        }

        const healthMonitor = computeHealthMonitorBaselines(dailyHistory);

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

    function computeRacePaceZone(paceSec, hrProfile = null) {
        const p = Number(paceSec);
        const rawMax = hrProfile ? firstFinite(hrProfile.maxHeartRateUsed, hrProfile.max_hr) : null;
        const hasProfile = rawMax !== null && rawMax > 100;
        const resolved = resolveHrZonesProfile(
            hasProfile && !hrProfile.maxHeartRateUsed
                ? { ...hrProfile, maxHeartRateUsed: rawMax }
                : hrProfile
        );
        const maxHr = hasProfile ? Math.round(resolved.maxHeartRateUsed) : 190;
        const source = hasProfile
            ? `Profil Zona HR Garmin Anda (Max HR ${maxHr} bpm)`
            : `Estimasi Zona Garmin Hub (Max HR ${maxHr} bpm)`;
        const z1Max = hasProfile ? Math.round(resolved.z2Floor - 1) : Math.round(maxHr * 0.60);
        const z2Max = hasProfile ? Math.round(resolved.z3Floor - 1) : Math.round(maxHr * 0.71);
        const z3Max = hasProfile ? Math.round(resolved.z4Floor - 1) : Math.round(maxHr * 0.795);
        const z4Max = hasProfile ? Math.round(resolved.z5Floor - 1) : Math.round(maxHr * 0.88);
        if (p < 300) {
            return { zone: 5, zoneLabel: "Zona 5 • Anaerobik Maksimal", hrRange: `> ${z4Max + 1} bpm`, source };
        }
        if (p < 345) {
            return { zone: 4, zoneLabel: "Zona 4 • Threshold / Ambang Laktat", hrRange: `${z3Max + 1}-${z4Max} bpm`, source };
        }
        if (p < 405) {
            return { zone: 3, zoneLabel: "Zona 3 • Aerobik Sedang / Tempo", hrRange: `${z2Max + 1}-${z3Max} bpm`, source };
        }
        if (p < 510) {
            return { zone: 2, zoneLabel: "Zona 2 • Aerobik Ringan / Fat Burn", hrRange: `${z1Max + 1}-${z2Max} bpm`, source };
        }
        return { zone: 1, zoneLabel: "Zona 1 • Pemulihan Aktif", hrRange: `< ${z1Max + 1} bpm`, source };
    }

    function buildExportPayload(data, mode = "latest", selectedDate = null) {
        const allDays = Array.isArray(data && data.daily_history) ? data.daily_history : [];
        const allActs = Array.isArray(data && data.activities) ? data.activities : [];
        const latestDay = allDays[0] || {};
        const latestDate = latestDay.calendar_date || AppFormatters.formatLocalDateYMD(new Date());

        if (mode === "selected" && selectedDate) {
            const idx = allDays.findIndex(d => d && d.calendar_date === selectedDate);
            const selectedDay = idx >= 0 ? allDays[idx] : null;
            const window7 = idx >= 0 ? allDays.slice(idx, idx + 7) : [];
            const actsUpTo = allActs.filter(a => a && (!a.calendar_date || a.calendar_date <= selectedDate)).slice(0, 10);
            return {
                exported_at: new Date().toISOString(),
                export_scope: "selected_date",
                scope_label: `Tanggal Pilihan (${AppFormatters.formatDateIndonesian(selectedDate)})`,
                selected_date: selectedDate,
                generated_at: (data && data.generated_at) || null,
                selected_day: selectedDay,
                window_7_days_ending_selected: window7,
                activities_up_to_selected: actsUpTo,
                suggested_filename: `garmin-telemetry-selected-${selectedDate}.json`
            };
        }
        if (mode === "30d") {
            return {
                exported_at: new Date().toISOString(),
                export_scope: "last_30_days",
                scope_label: `30 Hari Terakhir (${AppFormatters.formatDateIndonesian(latestDate)})`,
                latest_date: latestDate,
                generated_at: (data && data.generated_at) || null,
                daily_history_30d: allDays.slice(0, 30),
                activities_30d: allActs.slice(0, 30),
                suggested_filename: `garmin-telemetry-30d-${latestDate}.json`
            };
        }
        if (mode === "all") {
            return {
                exported_at: new Date().toISOString(),
                export_scope: "full_history",
                scope_label: `Seluruh Riwayat (${allDays.length} hari, ${allActs.length} aktivitas)`,
                latest_date: latestDate,
                generated_at: (data && data.generated_at) || null,
                performance_metrics: (data && data.performance_metrics) || {},
                daily_history: allDays,
                activities: allActs,
                suggested_filename: `garmin-telemetry-full-${latestDate}.json`
            };
        }
        return {
            exported_at: new Date().toISOString(),
            export_scope: "latest_summary",
            scope_label: `Ringkasan Terbaru (${AppFormatters.formatDateIndonesian(latestDate)})`,
            latest_date: latestDate,
            generated_at: (data && data.generated_at) || null,
            latest_sync: (data && data.latest_sync) || null,
            performance_metrics: (data && data.performance_metrics) || {},
            latest_day: latestDay,
            recent_7_days: allDays.slice(0, 7),
            recent_10_activities: allActs.slice(0, 10),
            suggested_filename: `garmin-telemetry-latest-${latestDate}.json`
        };
    }

    function evaluateActivityGoal(activity, goalType = "easy_z2", hrProfile = null) {
        if (!activity || typeof activity !== "object") {
            return {
                summary: "Data aktivitas tidak tersedia.",
                nextSessionAdvice: "Pilih sesi aktivitas yang valid.",
                dataNote: "Tidak ada data sesi."
            };
        }

        if (goalType === "strength") {
            const durMin = activity.duration_sec ? Math.round(activity.duration_sec / 60) : 0;
            const setsInfo = activity.total_sets != null ? `${activity.total_sets} set` : "data set/repetisi belum tersedia di ekspor Garmin";
            return {
                summary: `Sesi kekuatan ${durMin} menit (${setsInfo}).`,
                nextSessionAdvice: "Catat beban utama dan repetisi di jurnal atau Garmin Connect agar progres beban bisa dilacak antar sesi.",
                dataNote: "Evaluasi berdasarkan durasi dan metrik kekuatan yang tersedia di file ekspor."
            };
        }

        const hz = resolveHrZonesProfile(hrProfile);
        const targetMap = {
            easy_z2: { idx: 1, label: "Z2 (Lari Ringan)", minHr: hz.z2Floor, maxHr: hz.z3Floor - 1 },
            tempo_z3: { idx: 2, label: "Z3 (Tempo)", minHr: hz.z3Floor, maxHr: hz.z4Floor - 1 },
            threshold_z4: { idx: 3, label: "Z4 (Threshold)", minHr: hz.z4Floor, maxHr: hz.z5Floor - 1 },
            interval_z5: { idx: 4, label: "Z5 (Interval)", minHr: hz.z5Floor, maxHr: hz.maxHeartRateUsed }
        };
        const target = targetMap[goalType] || targetMap.easy_z2;

        const explicitZones = [1, 2, 3, 4, 5].map(z => Math.max(0, firstFinite(activity[`hr_zone_${z}_sec`], 0)));
        const explicitTotal = explicitZones.reduce((s, v) => s + v, 0);
        const legacyZones = Array.isArray(activity.hr_time_in_zones)
            ? activity.hr_time_in_zones
            : (Array.isArray(activity.time_in_hr_zones) ? activity.time_in_hr_zones : null);
        const zones = explicitTotal > 0
            ? explicitZones
            : (legacyZones && legacyZones.length >= 5 ? legacyZones.slice(0, 5).map(v => Math.max(0, Number(v) || 0)) : null);

        if (zones) {
            const total = zones.reduce((s, v) => s + v, 0);
            if (total > 0) {
                const inPct = Math.round((zones[target.idx] / total) * 100);
                const abovePct = Math.round((zones.slice(target.idx + 1).reduce((s, v) => s + v, 0) / total) * 100);
                const belowPct = Math.max(0, 100 - inPct - abovePct);
                const advice = abovePct > 20
                    ? `Sebanyak ${abovePct}% durasi melewati target ${target.label}. Turunkan pace awal 10-15 detik/km pada sesi berikutnya.`
                    : `Distribusi zona sudah terkendali di ${target.label}. Pertahankan ritme pemanasan dan konsistensi pace.`;
                return {
                    summary: `${inPct}% sesi di ${target.label}, ${abovePct}% di atas target, ${belowPct}% di bawah target.`,
                    nextSessionAdvice: advice,
                    dataNote: `Dihitung dari distribusi waktu 5 zona HR (Max HR ${hz.maxHeartRateUsed} bpm).`
                };
            }
        }

        const avgHr = Number(activity.avg_hr);
        if (Number.isFinite(avgHr) && avgHr > 0) {
            let summary, advice;
            if (avgHr > target.maxHr) {
                summary = `Rata-rata HR ${Math.round(avgHr)} bpm berada di atas target ${target.label} (${target.minHr}-${target.maxHr} bpm).`;
                advice = "Pada sesi berikutnya dengan tujuan yang sama, mulai lebih santai agar detak jantung stabil di zona target.";
            } else if (avgHr < target.minHr) {
                summary = `Rata-rata HR ${Math.round(avgHr)} bpm berada di bawah target ${target.label} (${target.minHr}-${target.maxHr} bpm).`;
                advice = "Intensitas tergolong ringan. Naikkan pace secara bertahap bila ingin mencapai stimulus target.";
            } else {
                summary = `Rata-rata HR ${Math.round(avgHr)} bpm tepat di dalam target ${target.label} (${target.minHr}-${target.maxHr} bpm).`;
                advice = "Eksekusi intensitas sesuai tujuan sesi. Pertahankan pola pemanasan dan pendinginan yang sama.";
            }
            return {
                summary,
                nextSessionAdvice: advice,
                dataNote: `Data interval per zona tidak tersedia; evaluasi memakai HR rata-rata vs profil Max HR ${hz.maxHeartRateUsed} bpm.`
            };
        }

        return {
            summary: `Data detak jantung tidak tersedia untuk mengevaluasi target ${target.label}.`,
            nextSessionAdvice: "Pastikan sensor HR aktif selama sesi agar evaluasi zona dapat dihitung.",
            dataNote: "Data HR dan interval zona kosong."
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
        resolveSleepMetrics: AppFormatters.resolveSleepMetrics,
        computeRacePaceZone,
        buildExportPayload,
        evaluateActivityGoal,
        formatDateIndonesian: AppFormatters.formatDateIndonesian,
        formatDurationJamMenit: AppFormatters.formatDurationJamMenit,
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
        getSleepPerfCategory,
        computeSleepCoaching,
        computeHealthMonitorBaselines,
        computeStrainRecoveryInsights,
        computeStressMonitor,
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
        analyzeAll
    });
})();

// =============================================================================
// 5. APP RENDERERS (DOM Hydration, Count-Up, Modals, Drilldown & 5 Pillars UI)
// =============================================================================
const AppRenderers = (() => {
    const F = AppFormatters;
    const S = AppState;
    const C = AppCharts;
    const E = GarminAnalyticsEngine;

    const ACTIVITY_TYPE_SVG = {
        running: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 16l4-2 3 3 5-5"/><circle cx="14" cy="4" r="2"/><path d="M9 10l3-3 4 2 4 4"/></svg>`,
        cycling: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm-3 11.5L8.5 10H14l2.5 4.5"/><path d="M12 17.5V14l4-3.5"/></svg>`,
        strength_training: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 5v14M18 5v14M2 9v6M22 9v6M6 12h12"/></svg>`,
        walking: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13" cy="4" r="1.5"/><path d="M7 21l3-7 3 2 3 5"/><path d="M10 14l1-5 4 2 2 4"/></svg>`,
        paddelball: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18M12 3a9 9 0 0 1 0 18"/></svg>`,
        tennis_v2: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M6.3 6.3a8.5 8.5 0 0 1 0 11.4"/><path d="M17.7 6.3a8.5 8.5 0 0 0 0 11.4"/></svg>`,
        breathwork: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4"/></svg>`
    };

    const SPORT_SYNONYMS = {
        running: ["lari", "running", "jogging", "run", "maraton", "sprin"],
        cycling: ["sepeda", "cycling", "bike", "gowes", "sepedaan"],
        strength_training: ["strength", "latihan beban", "beban", "gym", "angkat", "workout"],
        walking: ["jalan", "jalan kaki", "walking", "walk"],
        paddelball: ["padel", "paddle", "paddelball", "raket"],
        tennis_v2: ["tenis", "tennis", "tennis_v2", "raket"],
        breathwork: ["breathwork", "pernapasan", "napas", "relaksasi"]
    };

    function isReducedMotionActive() {
        const isExplicit = typeof document === "undefined" ||
            !document.documentElement ||
            (document.documentElement.getAttribute && document.documentElement.getAttribute("data-reduced-motion") === "true");
        return isExplicit &&
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    function easeOutCubic(t) {
        return 1 - Math.pow(1 - t, 3);
    }

    function animateCountUp(target, targetValue, options = {}) {
        const element = typeof target === "string" ? document.querySelector(target) : target;
        if (!element) return;

        const numTarget = F.firstFiniteNumber(targetValue);
        if (numTarget === null) {
            if (S.activeCountUpMap.has(element)) {
                if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
                    window.cancelAnimationFrame(S.activeCountUpMap.get(element));
                }
                S.activeCountUpMap.delete(element);
            }
            if (element.classList && typeof element.classList.remove === "function") {
                element.classList.remove("counting-active");
            }
            element.textContent = "--";
            return;
        }

        const { duration = 750, startValue = 0, format = "int", onComplete = null } = options;
        const formattedFinal = F.formatMetricValue(numTarget, format);
        const hasRAF = typeof window !== "undefined" && typeof window.requestAnimationFrame === "function";

        if (isReducedMotionActive() || !hasRAF) {
            if (S.activeCountUpMap.has(element)) {
                if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
                    window.cancelAnimationFrame(S.activeCountUpMap.get(element));
                }
                S.activeCountUpMap.delete(element);
            }
            if (element.classList && typeof element.classList.remove === "function") {
                element.classList.remove("counting-active");
            }
            element.textContent = formattedFinal;
            if (typeof onComplete === "function") onComplete();
            return;
        }

        if (S.activeCountUpMap.has(element)) {
            if (typeof window.cancelAnimationFrame === "function") {
                window.cancelAnimationFrame(S.activeCountUpMap.get(element));
            }
            S.activeCountUpMap.delete(element);
        }

        element.textContent = F.formatMetricValue(startValue, format);
        if (element.classList && typeof element.classList.add === "function") {
            element.classList.add("counting-active");
        }

        const startTime = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();

        function step(timestamp) {
            const currentTime = (typeof performance !== "undefined" && performance.now) ? timestamp : Date.now();
            const elapsed = currentTime - startTime;
            const progress = Math.min(Math.max(elapsed / duration, 0), 1);
            const easedProgress = easeOutCubic(progress);

            if (progress < 1) {
                const currentNumeric = startValue + (numTarget - startValue) * easedProgress;
                element.textContent = F.formatMetricValue(currentNumeric, format);
                const frameId = window.requestAnimationFrame(step);
                S.activeCountUpMap.set(element, frameId);
            } else {
                element.textContent = formattedFinal;
                if (element.classList && typeof element.classList.remove === "function") {
                    element.classList.remove("counting-active");
                }
                S.activeCountUpMap.delete(element);
                if (typeof onComplete === "function") onComplete();
            }
        }

        const initialFrameId = window.requestAnimationFrame(step);
        S.activeCountUpMap.set(element, initialFrameId);
    }

    function parseDisplayedMetricValue(el, format) {
        if (!el || typeof el.textContent !== "string") return 0;
        const raw = el.textContent.trim();
        if (!raw || raw === "--" || raw === "-") return 0;
        const normalized = format === "locale-int"
            ? raw.replace(/\./g, "").replace(",", ".")
            : raw.replace(/\./g, "").replace(",", ".");
        const parsed = Number(normalized);
        return Number.isFinite(parsed) ? parsed : 0;
    }

    function triggerMetricCountUpAnimations(data, options = {}) {
        const effectiveData = data || S.dashboardData;
        if (!effectiveData) return;

        const pick = S.getSelectedOrLatestDailyRow();
        const activeDay = pick.row || (effectiveData.daily_history && effectiveData.daily_history[0]) || {};
        const isLatest = !pick.isSelected || (effectiveData.daily_history && effectiveData.daily_history[0] && pick.dateStr === effectiveData.daily_history[0].calendar_date);
        const perf = effectiveData.performance_metrics || {};
        const sleepDay = activeDay.sleep_score != null
            ? activeDay
            : (!pick.isSelected && effectiveData.daily_history ? effectiveData.daily_history.find(d => d && d.sleep_score != null) || activeDay : activeDay);

        const startValues = (options && options.startValues) ? options.startValues : null;
        const getStart = (id, fallbackVal = 0) => (
            startValues && Object.prototype.hasOwnProperty.call(startValues, id) && Number.isFinite(startValues[id])
                ? startValues[id]
                : fallbackVal
        );
        const animDuration = 750;

        // Zero phantom fallback numbers: null -> "--"
        const stepsEl = document.getElementById("valSteps");
        if (stepsEl) {
            animateCountUp(stepsEl, F.firstFiniteNumber(activeDay.total_steps), {
                duration: animDuration, startValue: getStart("valSteps", 0), format: "locale-int"
            });
        }

        const bbEl = document.getElementById("valBodyBattery");
        if (bbEl) {
            const bbTarget = isLatest
                ? F.firstFiniteNumber(activeDay.bb_wake, activeDay.body_battery_latest, activeDay.body_battery_max)
                : F.firstFiniteNumber(activeDay.bb_wake);
            animateCountUp(bbEl, bbTarget, {
                duration: animDuration, startValue: getStart("valBodyBattery", 0), format: "int"
            });
        }

        const sleepEl = document.getElementById("valSleepScore");
        if (sleepEl) {
            animateCountUp(sleepEl, F.firstFiniteNumber(sleepDay.sleep_score), {
                duration: animDuration, startValue: getStart("valSleepScore", 0), format: "int"
            });
        }

        const rhrEl = document.getElementById("valRHR");
        if (rhrEl) {
            animateCountUp(rhrEl, F.firstFiniteNumber(activeDay.resting_hr), {
                duration: animDuration, startValue: getStart("valRHR", 0), format: "int"
            });
        }

        const vo2El = document.getElementById("perfVO2Max");
        if (vo2El) {
            animateCountUp(vo2El, F.firstFiniteNumber(perf.vo2_max_run), {
                duration: animDuration, startValue: getStart("perfVO2Max", 0), format: "decimal-1"
            });
        }

        const fageEl = document.getElementById("perfFitnessAge");
        if (fageEl) {
            const fageRaw = F.firstFiniteNumber(perf.fitness_age);
            animateCountUp(fageEl, fageRaw !== null ? Math.round(fageRaw) : null, {
                duration: animDuration, startValue: getStart("perfFitnessAge", 0), format: "int"
            });
        }

        const readinessEl = document.getElementById("readinessScoreVal") || document.getElementById("readinessScore");
        if (readinessEl) {
            const rawReadiness = (readinessEl.dataset && readinessEl.dataset.target != null && readinessEl.dataset.target !== "")
                ? readinessEl.dataset.target
                : readinessEl.textContent;
            const parsedReadiness = F.firstFiniteNumber(rawReadiness);
            animateCountUp(readinessEl, parsedReadiness, {
                duration: animDuration, startValue: getStart("readinessScoreVal", 0), format: "int"
            });
        }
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
        const isDark = C.isWhoopDarkTheme();
        if (!colorToken) return isDark ? "#38a9ea" : "#1a5470";
        const s = String(colorToken);
        if (s.includes("pine")) return isDark ? "#22d37c" : "#135e42";
        if (s.includes("ochre")) return isDark ? "#f2cc26" : "#854b07";
        if (s.includes("oxblood")) return isDark ? "#ff7585" : "#a61f31";
        if (s.includes("terracotta")) return isDark ? "#f08050" : "#8a3112";
        if (s.includes("bronze")) return isDark ? "#c4b8a6" : "#574e42";
        return isDark ? "#38a9ea" : "#1a5470";
    }

    function setPillTone(el, toneClass) {
        if (!el || !el.classList) return;
        el.classList.remove("tone-pine", "tone-ochre", "tone-oxblood", "tone-fjord", "tone-terracotta");
        if (toneClass) el.classList.add(toneClass);
    }

    function updateSyncStatusDisplay() {
        const banner = document.getElementById("syncStatusText");
        if (!banner) return;
        const data = S.dashboardData;
        if (!data || !data.generated_at) {
            banner.textContent = "Data Synced (Google Drive)";
            return;
        }
        const genDate = new Date(data.generated_at);
        const diffSec = Math.floor((new Date() - genDate) / 1000);
        let timeText = "";
        if (diffSec < 60) timeText = "Baru saja";
        else if (diffSec < 3600) timeText = `${Math.floor(diffSec / 60)} mnt lalu`;
        else if (diffSec < 86400) timeText = `${Math.floor(diffSec / 3600)} jam lalu`;
        else timeText = genDate.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
        banner.textContent = `Live Synced • ${timeText}`;
    }

    function showDataLoadNotice(msg) {
        const banner = document.getElementById("syncStatusText");
        if (banner && msg) banner.textContent = msg;
    }

    function showDashboardToast(message) {
        const toast = document.getElementById("dashboardToast");
        if (!toast) return;
        toast.textContent = message;
        if (toast.classList) toast.classList.add("is-visible");
        if (S.toastTimer && typeof clearTimeout === "function") clearTimeout(S.toastTimer);
        if (typeof setTimeout === "function") {
            S.toastTimer = setTimeout(() => {
                if (toast.classList) toast.classList.remove("is-visible");
            }, 3000);
        }
    }

    function renderHeaderMetadata() {
        const data = S.dashboardData;
        if (!data) return;
        const userNameEl = document.getElementById("userName");
        if (userNameEl) {
            const nameCand = (data.user_profile && (data.user_profile.full_name || data.user_profile.display_name))
                || data.user_name
                || (data.latest_sync && data.latest_sync.user_name);
            if (typeof nameCand === "string" && nameCand.trim()) {
                userNameEl.textContent = nameCand.trim();
            }
        }
        const deviceEl = document.getElementById("deviceBadge");
        if (deviceEl) {
            const devCand = (data.device && (data.device.name || data.device.model))
                || data.device_name
                || (data.latest_sync && data.latest_sync.device_model);
            if (typeof devCand === "string" && devCand.trim()) {
                deviceEl.textContent = devCand.trim();
            }
        }
        if (data.generated_at) {
            const genDate = new Date(data.generated_at);
            const footerEl = document.getElementById("footerSyncTime");
            if (footerEl) {
                footerEl.textContent = `Terakhir diperbarui: ${genDate.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}`;
            }
        }
    }

    function renderKPISparklines(history) {
        const safeHistory = Array.isArray(history) ? history : [];
        const last14Days = [...safeHistory].slice(0, 14).reverse();
        const pal = C.getThemePalette();

        const configs = [
            {
                key: "steps", svgId: "kpiSparkSteps", deltaId: "kpiDeltaSteps", color: pal.pine,
                higherIsBetter: true, mode: "pct", unit: "",
                extract: (d) => d && d.total_steps !== null && d.total_steps !== undefined && !isNaN(Number(d.total_steps)) ? Number(d.total_steps) : null
            },
            {
                key: "bb", svgId: "kpiSparkBB", deltaId: "kpiDeltaBB", color: pal.terracotta,
                higherIsBetter: true, mode: "diff", unit: " vs rata-rata 7 hari sebelumnya",
                extract: (d) => {
                    if (!d) return null;
                    const raw = d.body_battery_max !== null && d.body_battery_max !== undefined ? d.body_battery_max : d.body_battery_latest;
                    return raw !== null && raw !== undefined && !isNaN(Number(raw)) ? Number(raw) : null;
                }
            },
            {
                key: "sleep", svgId: "kpiSparkSleep", deltaId: "kpiDeltaSleep", color: pal.fjord,
                higherIsBetter: true, mode: "diff", unit: " vs rata-rata 7 hari sebelumnya",
                extract: (d) => d && d.sleep_score !== null && d.sleep_score !== undefined && !isNaN(Number(d.sleep_score)) ? Number(d.sleep_score) : null
            },
            {
                key: "rhr", svgId: "kpiSparkRHR", deltaId: "kpiDeltaRHR", color: pal.oxblood,
                higherIsBetter: false, mode: "diff", unit: " bpm",
                extract: (d) => d && d.resting_hr !== null && d.resting_hr !== undefined && !isNaN(Number(d.resting_hr)) ? Number(d.resting_hr) : null
            }
        ];

        configs.forEach(cfg => {
            const svgEl = document.getElementById(cfg.svgId);
            const deltaEl = document.getElementById(cfg.deltaId);
            const validVals = [];
            last14Days.forEach(d => {
                const val = cfg.extract(d);
                if (val !== null && isFinite(val)) validVals.push(val);
            });

            if (svgEl) {
                const w = 120, h = 28, padX = 4, padY = 4;
                const innerW = w - padX * 2;
                const innerH = h - padY * 2;
                if (validVals.length < 2) {
                    svgEl.innerHTML = `<line x1="${padX}" y1="${h / 2}" x2="${w - padX}" y2="${h / 2}" stroke="${cfg.color}" stroke-opacity="0.35" stroke-width="1.5" stroke-dasharray="3 3" />`;
                } else {
                    const minVal = Math.min(...validVals);
                    const maxVal = Math.max(...validVals);
                    const range = maxVal - minVal;
                    const coords = validVals.map((v, idx) => ({
                        x: Number((padX + (idx / (validVals.length - 1)) * innerW).toFixed(1)),
                        y: Number((range === 0 ? h / 2 : padY + innerH - ((v - minVal) / range) * innerH).toFixed(1))
                    }));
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
                if (deltaEl.classList) deltaEl.classList.remove("delta-up", "delta-down");
                const recent7 = validVals.slice(-7);
                const prior7 = validVals.slice(0, Math.max(0, validVals.length - 7));
                if (recent7.length === 0 || prior7.length === 0) {
                    deltaEl.textContent = "--";
                    return;
                }
                const avgRecent = recent7.reduce((s, v) => s + v, 0) / recent7.length;
                const avgPrior = prior7.reduce((s, v) => s + v, 0) / prior7.length;
                if (cfg.mode === "pct") {
                    if (avgPrior <= 0) { deltaEl.textContent = "--"; return; }
                    const pct = Math.round(((avgRecent - avgPrior) / avgPrior) * 100);
                    deltaEl.textContent = `${pct >= 0 ? "+" : ""}${pct}% vs rata-rata 7 hari sebelumnya`;
                    if (deltaEl.classList) deltaEl.classList.add(pct >= 0 ? "delta-up" : "delta-down");
                } else {
                    const diff = Math.round(avgRecent - avgPrior);
                    deltaEl.textContent = `${diff > 0 ? "+" : ""}${diff}${cfg.unit}`;
                    const isPositiveOutcome = cfg.higherIsBetter ? diff >= 0 : diff <= 0;
                    if (deltaEl.classList) deltaEl.classList.add(isPositiveOutcome ? "delta-up" : "delta-down");
                }
            }
        });
    }

    function renderKPIs(latest, history) {
        const data = S.dashboardData || {};
        history = Array.isArray(history) ? history : (Array.isArray(data.daily_history) ? data.daily_history : []);

        // Single-pass resolution using activePick (no duplicate steps pass or rAF race)
        const activePick = S.getSelectedOrLatestDailyRow();
        const activeDay = activePick.row || latest || history[0] || {};
        const isLatestDate = !activePick.isSelected || (history[0] && activePick.dateStr === history[0].calendar_date);

        // 1. Steps
        const valStepsEl = document.getElementById("valSteps");
        const stepProgressEl = document.getElementById("stepProgress");
        const stepSubEl = document.getElementById("stepGoalSubtext");
        const activeSteps = F.firstFiniteNumber(activeDay.total_steps);
        const goalRaw = F.firstFiniteNumber(activeDay.step_goal);
        const activeGoal = (goalRaw !== null && goalRaw > 0) ? goalRaw : F.DEFAULT_STEP_GOAL;
        const pct = (activeSteps !== null && activeGoal > 0)
            ? Math.min(100, Math.round((activeSteps / activeGoal) * 100))
            : 0;

        if (valStepsEl) valStepsEl.textContent = activeSteps !== null ? F.fmtInt(activeSteps) : "--";
        if (stepProgressEl && stepProgressEl.style) {
            const hasRAF = typeof window !== "undefined" && typeof window.requestAnimationFrame === "function";
            if (isReducedMotionActive() || !hasRAF || S.hasAnimatedInitialMetrics) {
                stepProgressEl.style.transition = S.hasAnimatedInitialMetrics ? "width 0.8s cubic-bezier(0.16, 1, 0.3, 1)" : "none";
                stepProgressEl.style.width = `${pct}%`;
            } else {
                stepProgressEl.style.transition = "none";
                stepProgressEl.style.width = "0%";
                void stepProgressEl.offsetWidth;
                stepProgressEl.style.transition = "width 1.2s cubic-bezier(0.16, 1, 0.3, 1)";
                window.requestAnimationFrame(() => {
                    stepProgressEl.style.width = `${pct}%`;
                });
            }
        }
        if (stepSubEl) {
            stepSubEl.textContent = activeSteps !== null
                ? `Target: ${F.fmtInt(activeGoal)} (${pct}% tercapai) • ${F.formatDateIndonesian(activePick.dateStr)}`
                : `Data langkah kosong • ${F.formatDateIndonesian(activePick.dateStr)}`;
        }

        // 2. Body Battery & Stress
        const bb = isLatestDate
            ? F.firstFiniteNumber(activeDay.bb_wake, activeDay.body_battery_latest, activeDay.body_battery_max)
            : F.firstFiniteNumber(activeDay.bb_wake);
        const stress = F.firstFiniteNumber(activeDay.avg_stress);
        const valBBEl = document.getElementById("valBodyBattery");
        if (valBBEl) valBBEl.textContent = bb !== null ? String(Math.round(bb)) : "--";
        const bbSubEl = document.getElementById("bodyBatterySubtext");
        if (bbSubEl) {
            bbSubEl.textContent = stress !== null
                ? `Stres Harian Rata-rata: ${Math.round(stress)} (${stress < 25 ? "Rendah/Pemulihan" : "Sedang"})`
                : `Data stres & Body Battery kosong (${F.formatDateIndonesian(activePick.dateStr)})`;
        }
        const bbBadge = document.getElementById("badgeBodyBattery");
        if (bbBadge) {
            if (bb === null) {
                bbBadge.textContent = "Data Kosong";
                bbBadge.className = "kpi-badge";
            } else if (bb >= 50) {
                bbBadge.textContent = "Bertenaga";
                bbBadge.className = "kpi-badge badge-success";
            } else {
                bbBadge.textContent = "Perlu Istirahat";
                bbBadge.className = "kpi-badge badge-warning";
            }
        }

        // 3. Sleep Score & Duration
        const score = F.firstFiniteNumber(activeDay.sleep_score);
        const sleepMet = F.resolveSleepMetrics(activeDay);
        const valSleepEl = document.getElementById("valSleepScore");
        if (valSleepEl) valSleepEl.textContent = score !== null ? String(Math.round(score)) : "--";
        const valSleepDurEl = document.getElementById("valSleepDuration");
        if (valSleepDurEl) {
            valSleepDurEl.textContent = sleepMet.hasData && sleepMet.actualSec !== null
                ? F.formatDurationJamMenit(sleepMet.actualSec)
                : "--";
        }
        const sleepSubEl = document.getElementById("sleepQualitySubtext");
        if (sleepSubEl) {
            const qual = activeDay.sleep_quality_qualifier || (score !== null ? "Tercatat" : "Kosong");
            sleepSubEl.textContent = sleepMet.hasData
                ? `Status: ${qual} • ${sleepMet.efficiencyLabel}`
                : `Data tidur kosong (${F.formatDateIndonesian(activePick.dateStr)})`;
        }

        // 4. Resting Heart Rate (numeric ONLY — sibling <span class="kpi-unit">bpm</span> handles unit)
        const rhr = F.firstFiniteNumber(activeDay.resting_hr);
        const spo2 = F.firstFiniteNumber(activeDay.avg_spo2);
        const valRHREl = document.getElementById("valRHR");
        if (valRHREl) valRHREl.textContent = rhr !== null ? String(Math.round(rhr)) : "--";
        const rhrSubEl = document.getElementById("rhrSubtext");
        if (rhrSubEl) {
            rhrSubEl.textContent = spo2 !== null
                ? `SpO2: ${Math.round(spo2)}% • ${F.formatDateIndonesian(activePick.dateStr)}`
                : `SpO2: -- • ${F.formatDateIndonesian(activePick.dateStr)}`;
        }
        if (data.performance_metrics && data.performance_metrics.vo2_max_run != null) {
            const vo2BadgeEl = document.getElementById("badgeVO2Max");
            if (vo2BadgeEl) vo2BadgeEl.textContent = `VO2 Max ${F.fmtDecimal(data.performance_metrics.vo2_max_run, 1)}`;
        }

        renderKPISparklines(history);
    }

    function renderChartsOverview(precomputedResult = null) {
        const data = S.dashboardData;
        if (!data || !data.daily_history) return;

        const allDays = [...data.daily_history].reverse();
        const history = allDays.slice(-S.currentRange);

        C.renderStepsChart(history);
        C.renderBodyBatteryChart(history);
        C.renderSleepChart(history);
        C.renderRHRChart(history);
        C.renderRecoveryCorrelationChart(history);
        C.renderSleepArchitectureChart(history);

        const res = precomputedResult || S.latestAnalyticsResult || E.analyzeAll(data, null, {
            rangeDays: S.currentRange,
            recoveryMode: S.selectedRecoveryModel
        });
        S.latestAnalyticsResult = res;
        renderSleepCoachingPanel(res);
        renderStrainRecoverySection(res);
    }

    // -------------------------------------------------------------------------
    // KPI Drilldown & Goal Simulator
    // -------------------------------------------------------------------------
    const KPI_CONFIGS = {
        steps: {
            title: "Langkah Harian",
            heading: "Analisis Historis & Simulasi Target Langkah",
            unit: "langkah",
            min: 3000, max: 15000, step: 500, defaultTarget: 5000,
            sliderMinLabel: "3.000", sliderMidLabel: "9.000", sliderMaxLabel: "15.000",
            targetUnit: "langkah/hari", higherIsBetter: true,
            getValue: d => d.total_steps,
            predicate: (d, target) => (d.total_steps || 0) >= target,
            formatVal: v => F.fmtInt(v),
            findPB: (history) => {
                let maxSteps = null;
                let maxDate = "";
                history.forEach(d => {
                    if (d && d.total_steps != null && Number.isFinite(Number(d.total_steps))) {
                        const val = Number(d.total_steps);
                        if (maxSteps === null || val > maxSteps) { maxSteps = val; maxDate = d.calendar_date; }
                    }
                });
                return { val: maxSteps, date: maxDate ? F.formatDateIndo(maxDate) : "--", label: "Rekor Terbaik (PB)" };
            }
        },
        body_battery: {
            title: "Body Battery",
            heading: "Analisis Historis & Simulasi Target Body Battery",
            unit: "poin",
            min: 50, max: 95, step: 5, defaultTarget: 75,
            sliderMinLabel: "50", sliderMidLabel: "75", sliderMaxLabel: "95",
            targetUnit: "poin", higherIsBetter: true,
            getValue: d => (d.body_battery_max !== null && d.body_battery_max !== undefined) ? d.body_battery_max : d.body_battery_latest,
            predicate: (d, target) => (((d.body_battery_max !== null && d.body_battery_max !== undefined) ? d.body_battery_max : d.body_battery_latest) || 0) >= target,
            formatVal: v => F.fmtInt(v),
            findPB: (history) => {
                let maxBB = null;
                let maxDate = "";
                history.forEach(d => {
                    const val = F.firstFiniteNumber(d && d.body_battery_max, d && d.body_battery_latest);
                    if (val !== null && (maxBB === null || val > maxBB)) { maxBB = val; maxDate = d.calendar_date; }
                });
                return { val: maxBB, date: maxDate ? F.formatDateIndo(maxDate) : "--", label: "Puncak Tertinggi" };
            }
        },
        sleep: {
            title: "Kualitas Tidur",
            heading: "Analisis Historis & Simulasi Target Skor Tidur",
            unit: "skor",
            min: 50, max: 95, step: 5, defaultTarget: 70,
            sliderMinLabel: "50", sliderMidLabel: "70", sliderMaxLabel: "95",
            targetUnit: "skor", higherIsBetter: true,
            getValue: d => d.sleep_score,
            predicate: (d, target) => d.sleep_score !== null && d.sleep_score !== undefined && d.sleep_score >= target,
            formatVal: v => F.fmtInt(v),
            findPB: (history) => {
                let maxSleep = null;
                let maxDate = "";
                history.forEach(d => {
                    const val = F.firstFiniteNumber(d && d.sleep_score);
                    if (val !== null && (maxSleep === null || val > maxSleep)) { maxSleep = val; maxDate = d.calendar_date; }
                });
                return { val: maxSleep, date: maxDate ? F.formatDateIndo(maxDate) : "--", label: "Skor Tidur Tertinggi" };
            }
        },
        rhr: {
            title: "Resting Heart Rate",
            heading: "Analisis Historis & Simulasi Target Resting HR",
            unit: "bpm",
            min: 45, max: 65, step: 1, defaultTarget: 55,
            sliderMinLabel: "45", sliderMidLabel: "55", sliderMaxLabel: "65",
            targetUnit: "bpm", higherIsBetter: false,
            getValue: d => d.resting_hr,
            predicate: (d, target) => d.resting_hr !== null && d.resting_hr !== undefined && d.resting_hr <= target,
            formatVal: v => F.fmtInt(v),
            findPB: (history) => {
                let minRHR = null;
                let minDate = "";
                history.forEach(d => {
                    const val = F.firstFiniteNumber(d && d.resting_hr);
                    if (val !== null && val > 0 && (minRHR === null || val < minRHR)) { minRHR = val; minDate = d.calendar_date; }
                });
                return { val: minRHR, date: minDate ? F.formatDateIndo(minDate) : "--", label: "RHR Terendah (Optimal)" };
            }
        }
    };

    function calculateStreaks(history, predicate) {
        if (!history || !Array.isArray(history) || history.length === 0) return { current: 0, longest: 0 };
        let current = 0;
        const startIdx = predicate(history[0]) ? 0 : (history[1] && predicate(history[1]) ? 1 : -1);
        if (startIdx >= 0) {
            for (let i = startIdx; i < history.length; i++) {
                if (predicate(history[i])) current++; else break;
            }
        }
        let longest = 0, temp = 0;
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

    function syncKpiAriaExpanded(activeType) {
        document.querySelectorAll(".kpi-card[data-kpi-type]").forEach(c => {
            const isActive = Boolean(activeType && c.dataset && c.dataset.kpiType === activeType);
            if (c.classList) c.classList.toggle("is-active-drilldown", isActive);
            if (typeof c.setAttribute === "function") c.setAttribute("aria-expanded", isActive ? "true" : "false");
        });
        document.querySelectorAll(".kpi-card-trigger[data-kpi-type]").forEach(btn => {
            const isActive = Boolean(activeType && btn.dataset && btn.dataset.kpiType === activeType);
            if (typeof btn.setAttribute === "function") btn.setAttribute("aria-expanded", isActive ? "true" : "false");
        });
    }

    function openKpiDrilldown(type, scrollTo = true) {
        const config = KPI_CONFIGS[type];
        if (!config) return;
        S.activeKpiType = type;
        const panel = document.getElementById("kpiDrilldownPanel");
        if (!panel) return;

        syncKpiAriaExpanded(type);
        if (panel.classList) panel.classList.remove("is-hidden");
        if (panel.style && panel.style.display === "none") panel.style.display = "";

        const tagEl = document.getElementById("drilldownMetricTag");
        if (tagEl) tagEl.textContent = config.title;
        const headingEl = document.getElementById("drilldownHeading");
        if (headingEl) headingEl.textContent = config.heading;

        const history = (S.dashboardData && S.dashboardData.daily_history) ? S.dashboardData.daily_history : [];
        const w7 = history.slice(0, 7);
        const vals7 = w7.map(config.getValue).filter(v => v !== null && v !== undefined && !isNaN(Number(v))).map(Number);
        const avg7 = vals7.length > 0 ? (vals7.reduce((s, v) => s + v, 0) / vals7.length) : null;

        const w30 = history.slice(0, 30);
        const vals30 = w30.map(config.getValue).filter(v => v !== null && v !== undefined && !isNaN(Number(v))).map(Number);
        const avg30 = vals30.length > 0 ? (vals30.reduce((s, v) => s + v, 0) / vals30.length) : null;

        const deltaPct = (avg7 !== null && avg30 !== null && avg30 > 0) ? ((avg7 - avg30) / avg30) * 100 : null;
        const deltaFormatted = deltaPct !== null
            ? `${deltaPct >= 0 ? "+" : ""}${F.fmtDecimal(deltaPct, 1)}%`
            : "--";

        const avg7El = document.getElementById("kpiAvg7");
        const avg7UnitEl = document.getElementById("kpiAvg7Unit");
        if (avg7El) avg7El.textContent = config.formatVal(avg7);
        if (avg7UnitEl) avg7UnitEl.textContent = config.unit;

        const avg30El = document.getElementById("kpiAvg30");
        const avg30UnitEl = document.getElementById("kpiAvg30Unit");
        const deltaEl = document.getElementById("kpiAvgDelta");
        if (avg30El) avg30El.textContent = config.formatVal(avg30);
        if (avg30UnitEl) avg30UnitEl.textContent = config.unit;
        if (deltaEl) {
            deltaEl.textContent = deltaFormatted;
            const isGood = deltaPct === null ? true : (config.higherIsBetter ? (deltaPct >= 0) : (deltaPct <= 0));
            deltaEl.className = `drilldown-delta-badge ${isGood ? "badge-up" : "badge-down"}`;
        }

        const pb = config.findPB(history);
        const pbLabelEl = document.getElementById("kpiBestLabel");
        const pbValEl = document.getElementById("kpiPersonalBest");
        const pbUnitEl = document.getElementById("kpiPersonalBestUnit");
        const pbDateEl = document.getElementById("kpiPersonalBestDate");
        if (pbLabelEl) pbLabelEl.textContent = pb.label;
        if (pbValEl) pbValEl.textContent = config.formatVal(pb.val);
        if (pbUnitEl) pbUnitEl.textContent = config.unit;
        if (pbDateEl) pbDateEl.textContent = pb.date;

        const streaks = calculateStreaks(history, d => config.predicate(d, config.defaultTarget));
        const curStreakEl = document.getElementById("kpiCurrentStreak");
        const longStreakEl = document.getElementById("kpiLongestStreak");
        if (curStreakEl) curStreakEl.textContent = String(streaks.current);
        if (longStreakEl) longStreakEl.textContent = String(streaks.longest);

        const slider = document.getElementById("kpiGoalSlider");
        if (slider) {
            slider.min = config.min;
            slider.max = config.max;
            slider.step = config.step;
            const initVal = (type === "steps" && history[0] && history[0].step_goal) ? history[0].step_goal : config.defaultTarget;
            slider.value = initVal;
            S.currentKpiTargetVal = initVal;

            const minLbl = document.getElementById("kpiSliderMinLabel");
            const midLbl = document.getElementById("kpiSliderMidLabel");
            const maxLbl = document.getElementById("kpiSliderMaxLabel");
            if (minLbl) minLbl.textContent = config.sliderMinLabel;
            if (midLbl) midLbl.textContent = config.sliderMidLabel;
            if (maxLbl) maxLbl.textContent = config.sliderMaxLabel;

            const targetUnitEl = document.getElementById("kpiSimulatedTargetUnit");
            if (targetUnitEl) targetUnitEl.textContent = config.targetUnit;

            updateKpiSimulator(type, initVal);
        }

        if (scrollTo && typeof panel.scrollIntoView === "function") {
            panel.scrollIntoView({ behavior: isReducedMotionActive() ? "auto" : "smooth", block: "nearest" });
        }
    }

    function closeKpiDrilldown() {
        S.activeKpiType = null;
        const panel = document.getElementById("kpiDrilldownPanel");
        if (panel && panel.classList) panel.classList.add("is-hidden");
        syncKpiAriaExpanded(null);
    }

    function updateKpiSimulator(type, targetVal) {
        const config = KPI_CONFIGS[type];
        if (!config) return;
        const numTarget = Number(targetVal);
        S.currentKpiTargetVal = numTarget;

        const targetDisplayEl = document.getElementById("kpiSimulatedTargetVal");
        if (targetDisplayEl) targetDisplayEl.textContent = config.formatVal(numTarget);

        const history = (S.dashboardData && S.dashboardData.daily_history) ? S.dashboardData.daily_history : [];
        const N = Math.min(30, history.length);
        const subHistory = history.slice(0, N);
        const hits = subHistory.filter(d => config.predicate(d, numTarget)).length;
        const hitPct = N > 0 ? Math.round((hits / N) * 100) : 0;

        const hitRateEl = document.getElementById("kpiSimulatedHitRate");
        if (hitRateEl) hitRateEl.textContent = `${hits} / ${N} hari (${hitPct}%)`;

        const latestDay = history[0] || {};
        let todayVal = config.getValue(latestDay);
        if (todayVal === null || todayVal === undefined || isNaN(Number(todayVal))) todayVal = 0;

        let progressPct = 0;
        if (config.higherIsBetter) {
            progressPct = numTarget > 0 ? Math.min(100, Math.round((todayVal / numTarget) * 100)) : 0;
        } else {
            if (todayVal <= numTarget && todayVal > 0) progressPct = 100;
            else if (todayVal > 0) progressPct = Math.min(100, Math.max(0, Math.round((numTarget / todayVal) * 100)));
        }

        const todayProgEl = document.getElementById("kpiSimTodayProgress");
        if (todayProgEl) todayProgEl.textContent = `${progressPct}%`;
        const todayRatioEl = document.getElementById("kpiSimTodayRatio");
        if (todayRatioEl) todayRatioEl.textContent = `(${config.formatVal(todayVal)} / ${config.formatVal(numTarget)})`;
        const progFillEl = document.getElementById("kpiSimulatedProgressFill");
        if (progFillEl && progFillEl.style) progFillEl.style.width = `${progressPct}%`;

        const streaks = calculateStreaks(history, d => config.predicate(d, numTarget));
        const curStreakEl = document.getElementById("kpiCurrentStreak");
        const longStreakEl = document.getElementById("kpiLongestStreak");
        if (curStreakEl) curStreakEl.textContent = String(streaks.current);
        if (longStreakEl) longStreakEl.textContent = String(streaks.longest);

        const verdictEl = document.getElementById("kpiSimVerdict");
        if (verdictEl) {
            verdictEl.textContent = config.higherIsBetter
                ? `Meningkatkan target ke ${config.formatVal(numTarget)} ${config.unit} akan menuntut konsistensi ${hitPct}% berdasarkan riwayat 30 hari Anda.`
                : `Target Resting HR <= ${F.fmtInt(numTarget)} bpm tercapai pada ${hitPct}% hari dalam 30 hari terakhir. Pertahankan manajemen stres dan pemulihan optimal.`;
        }
    }

    // -------------------------------------------------------------------------
    // Sleep Inspector, 90-Day Heatmap & Activities / Compare / Modal
    // -------------------------------------------------------------------------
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

        if (scoreEl) {
            if (day.sleep_score !== null && day.sleep_score !== undefined) {
                const qual = day.sleep_quality_qualifier ? ` (${day.sleep_quality_qualifier})` : "";
                scoreEl.textContent = `${F.fmtInt(day.sleep_score)}${qual}`;
            } else {
                scoreEl.textContent = "--";
            }
        }

        if (totalEl) {
            const sleepDisplaySec = sleepPhaseSum > 0 ? sleepPhaseSum : (Number(day.total_sleep_sec || day.sleeping_seconds) || 0);
            const inBedDisplaySec = inBedTotal > 0 ? inBedTotal : (Number(day.sleeping_seconds) || 0);
            if (sleepDisplaySec > 0 && inBedDisplaySec > 0 && inBedDisplaySec !== sleepDisplaySec) {
                totalEl.textContent = `${F.formatSleepHM(sleepDisplaySec)} (${F.formatSleepHM(inBedDisplaySec)})`;
            } else {
                totalEl.textContent = F.formatSleepHM(sleepDisplaySec || inBedDisplaySec);
            }
        }

        if (stressEl) {
            stressEl.textContent = (day.avg_sleep_stress !== null && day.avg_sleep_stress !== undefined && !isNaN(Number(day.avg_sleep_stress)))
                ? F.fmtInt(day.avg_sleep_stress)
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
            if (vEl) vEl.textContent = inBedTotal > 0 ? `${F.formatSleepHM(p.sec)} (${p.pct}%)` : "--";
            if (fEl && fEl.style) fEl.style.width = `${inBedTotal > 0 ? p.pct : 0}%`;
        });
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
        if (!day || day.total_steps === null || day.total_steps === undefined) return { level: 0, isEmpty: true };
        const steps = Number(day.total_steps) || 0;
        const goal = (Number(day.step_goal) > 0) ? Number(day.step_goal) : F.DEFAULT_STEP_GOAL;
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
        const days = (S.dashboardData && Array.isArray(S.dashboardData.daily_history)) ? S.dashboardData.daily_history : [];
        const acts = (S.dashboardData && Array.isArray(S.dashboardData.activities)) ? S.dashboardData.activities : [];
        days.forEach(d => { if (d && d.calendar_date) dayMap.set(d.calendar_date, d); });
        acts.forEach(a => {
            const dt = a.calendar_date || (a.start_time_local ? String(a.start_time_local).slice(0, 10) : null);
            if (dt) {
                if (!actMap.has(dt)) actMap.set(dt, []);
                actMap.get(dt).push(a);
            }
        });
        return { dayMap, actMap, days };
    }

    function renderHeatmapDayInspector(dateStr, day, dayActs) {
        const inspector = document.getElementById("heatmapDayInspector");
        if (!inspector) return;

        const formattedDate = F.formatDateIndo(dateStr) || dateStr;
        const stepsStr = day && day.total_steps != null
            ? `${F.fmtInt(day.total_steps)} / ${F.fmtInt((Number(day.step_goal) > 0) ? day.step_goal : F.DEFAULT_STEP_GOAL)}`
            : "--";
        const bbStr = day && (day.body_battery_max != null || day.body_battery_min != null)
            ? `${day.body_battery_max != null ? F.fmtInt(day.body_battery_max) : "--"} / ${day.body_battery_min != null ? F.fmtInt(day.body_battery_min) : "--"}`
            : "--";
        const sleepStr = day && day.sleep_score != null ? F.fmtInt(day.sleep_score) : "--";
        const rhrStr = day && day.resting_hr != null ? `${F.fmtInt(day.resting_hr)} bpm` : "--";
        const stressStr = day && day.avg_stress != null ? F.fmtInt(day.avg_stress) : "--";

        const workoutsHtml = (dayActs && dayActs.length > 0)
            ? dayActs.map(a => {
                const label = ACTIVITY_TYPE_LABELS[a.activity_type] || a.activity_type || "Latihan";
                const name = a.activity_name || label;
                return `<button type="button" class="heatmap-workout-pill" data-activity-id="${F.escapeHtml(a.activity_id)}">${F.escapeHtml(name)} (${F.escapeHtml(label)})</button>`;
            }).join("")
            : `<span class="section-subtitle">Tidak ada sesi latihan tercatat pada tanggal ini</span>`;

        inspector.innerHTML = `
            <div class="heatmap-insp-header">
                <span class="heatmap-insp-date">${F.escapeHtml(formattedDate)}</span>
                <span class="section-subtitle">${day ? "Telemetri Harian Tersedia" : "Tidak ada sinkronisasi pada tanggal ini"}</span>
            </div>
            <div class="heatmap-insp-metrics">
                <div class="heatmap-insp-stat"><span>Langkah / Target</span><strong>${F.escapeHtml(stepsStr)}</strong></div>
                <div class="heatmap-insp-stat"><span>Body Battery (Max/Min)</span><strong>${F.escapeHtml(bbStr)}</strong></div>
                <div class="heatmap-insp-stat"><span>Skor Tidur</span><strong>${F.escapeHtml(sleepStr)}</strong></div>
                <div class="heatmap-insp-stat"><span>Resting HR</span><strong>${F.escapeHtml(rhrStr)}</strong></div>
                <div class="heatmap-insp-stat"><span>Stres Rata-rata</span><strong>${F.escapeHtml(stressStr)}</strong></div>
            </div>
            <div class="heatmap-workouts-row">${workoutsHtml}</div>
        `;
    }

    function selectHeatmapDate(dateStr) {
        S.selectedHeatmapDate = dateStr;
        const grid = document.getElementById("heatmapGrid");
        if (grid && typeof grid.querySelectorAll === "function") {
            grid.querySelectorAll(".heatmap-cell[data-date]").forEach(c => {
                if (c.classList) c.classList.toggle("is-selected", c.dataset && c.dataset.date === dateStr);
            });
        }
        const { dayMap, actMap } = getHeatmapMaps();
        renderHeatmapDayInspector(dateStr, dayMap.get(dateStr) || null, actMap.get(dateStr) || []);
    }

    function renderTelemetryHeatmap() {
        const grid = document.getElementById("heatmapGrid");
        if (!grid || !S.dashboardData) return;

        const { dayMap, actMap, days } = getHeatmapMaps();
        const latestValid = days.find(d => d && d.calendar_date) || null;
        const endDate = latestValid ? (F.parseLocalDateYMD(latestValid.calendar_date) || new Date()) : new Date();
        const spanDays = 90;
        const startDate = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() - (spanDays - 1));
        const startMonIdx = (startDate.getDay() + 6) % 7;

        let html = "";
        for (let s = 0; s < startMonIdx; s++) {
            html += `<button type="button" class="heatmap-cell level-0 heatmap-spacer" disabled aria-hidden="true" tabindex="-1"></button>`;
        }

        const monthStarts = [];
        let lastMonthKey = "";
        const datesInSpan = [];
        let activeDays = 0, goalHits = 0, workoutDays = 0, totalWorkouts = 0;

        for (let i = 0; i < spanDays; i++) {
            const cur = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
            const dateStr = F.formatLocalDateYMD(cur);
            datesInSpan.push(dateStr);

            const colIdx = Math.floor((startMonIdx + i) / 7);
            const monthKey = `${cur.getFullYear()}-${cur.getMonth()}`;
            if (monthKey !== lastMonthKey) {
                monthStarts.push({ col: colIdx, label: F.ID_MONTHS_SHORT[cur.getMonth()] || "" });
                lastMonthKey = monthKey;
            }

            const day = dayMap.get(dateStr) || null;
            const dayActs = actMap.get(dateStr) || [];
            if (day && day.total_steps != null && Number(day.total_steps) > 0) {
                activeDays++;
                const goal = Number(day.step_goal) > 0 ? Number(day.step_goal) : F.DEFAULT_STEP_GOAL;
                if (Number(day.total_steps) >= goal) goalHits++;
            }
            if (dayActs.length > 0) {
                workoutDays++;
                totalWorkouts += dayActs.length;
            }

            const { level, isEmpty } = computeHeatmapLevel(S.heatmapMode, day, dayActs);
            const emptyAttr = isEmpty ? ' data-empty="true"' : "";
            const labelDate = F.formatDateIndo(dateStr);
            const stepsText = day && day.total_steps != null ? `${F.fmtInt(day.total_steps)} langkah` : "Tidak ada data";
            const titleStr = `${labelDate} • ${stepsText}${dayActs.length > 0 ? ` • ${dayActs.length} latihan` : ""}`;

            html += `<button type="button" class="heatmap-cell level-${level}" data-date="${dateStr}"${emptyAttr} role="button" tabindex="0" title="${F.escapeHtml(titleStr)}" aria-label="${F.escapeHtml(titleStr)}"></button>`;
        }

        grid.innerHTML = html;

        const monthsEl = document.getElementById("heatmapMonths");
        if (monthsEl) {
            const filteredMonths = monthStarts.filter((m, idx) => !(idx === 0 && monthStarts.length > 1 && (monthStarts[1].col - m.col) < 2));
            monthsEl.innerHTML = filteredMonths.map(m =>
                `<span class="heatmap-month-label" style="grid-column: ${m.col + 1}">${F.escapeHtml(m.label)}</span>`
            ).join("");
        }

        const summaryEl = document.getElementById("heatmapSummaryStats");
        if (summaryEl) {
            const hitRatePct = activeDays > 0 ? Math.round((goalHits / activeDays) * 100) : 0;
            summaryEl.innerHTML = `
                <span class="heatmap-summary-chip">Hari Aktif: <strong>${activeDays}/90</strong></span>
                <span class="heatmap-summary-chip">Target Langkah: <strong>${goalHits} (${hitRatePct}%)</strong></span>
                <span class="heatmap-summary-chip">Latihan: <strong>${totalWorkouts} sesi (${workoutDays}h)</strong></span>
            `;
        }

        let defaultDate = S.selectedHeatmapDate && datesInSpan.includes(S.selectedHeatmapDate)
            ? S.selectedHeatmapDate
            : null;
        if (!defaultDate) {
            const reversedDates = [...datesInSpan].reverse();
            defaultDate = reversedDates.find(dt => dayMap.has(dt)) || datesInSpan[datesInSpan.length - 1];
        }
        if (defaultDate) selectHeatmapDate(defaultDate);
    }

    function activityMatchesSearch(a, rawQuery) {
        if (!rawQuery) return true;
        const q = String(rawQuery).trim().toLowerCase();
        if (!q) return true;
        if (a.activity_name && String(a.activity_name).toLowerCase().includes(q)) return true;
        const typeKey = String(a.activity_type || "").toLowerCase();
        if (typeKey.includes(q)) return true;
        const synList = SPORT_SYNONYMS[typeKey] || [];
        if (synList.some(s => s.includes(q) || q.includes(s))) return true;
        if (a.calendar_date && String(a.calendar_date).includes(q)) return true;
        if (a.start_time_local && String(a.start_time_local).toLowerCase().includes(q)) return true;
        if (a.location_name && String(a.location_name).toLowerCase().includes(q)) return true;
        return false;
    }

    function sortActivities(list, sortKey) {
        const copy = [...list];
        const hz = S.dashboardData ? S.dashboardData.hr_zones_profile : null;
        switch (sortKey) {
            case "strain": {
                // Memoize strain scores prior to sorting
                const strainMap = new Map();
                copy.forEach(act => {
                    strainMap.set(act, E.computeActivityStrainSummary(act, null, hz).sessionStrain);
                });
                return copy.sort((a, b) => {
                    const sA = strainMap.get(a) || 0;
                    const sB = strainMap.get(b) || 0;
                    if (sB !== sA) return sB - sA;
                    return (b.start_time_local || b.calendar_date || "").localeCompare(a.start_time_local || a.calendar_date || "");
                });
            }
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

    function getFilteredSortedActivities() {
        if (!S.dashboardData || !Array.isArray(S.dashboardData.activities)) return [];
        let activities = S.dashboardData.activities;
        if (S.currentActivityFilter !== "all") {
            activities = activities.filter(a => a.activity_type === S.currentActivityFilter);
        }
        if (S.currentActivitySearch) {
            activities = activities.filter(a => activityMatchesSearch(a, S.currentActivitySearch));
        }
        return sortActivities(activities, S.currentActivitySort);
    }

    function renderActivities() {
        const container = document.getElementById("activitiesGrid");
        if (!container || !S.dashboardData) return;

        const activities = getFilteredSortedActivities();
        const countEl = document.getElementById("activityResultsCount");
        const loadMoreBtn = document.getElementById("loadMoreActivitiesBtn");

        if (activities.length === 0) {
            if (countEl) countEl.textContent = "0 aktivitas ditemukan";
            if (loadMoreBtn && loadMoreBtn.classList) loadMoreBtn.classList.add("is-hidden");
            container.innerHTML = `<div class="empty-state-msg">Tidak ada aktivitas yang sesuai dengan kriteria filter atau pencarian.</div>`;
            return;
        }

        const visibleActivities = activities.slice(0, S.activitiesDisplayLimit);
        if (countEl) {
            countEl.textContent = `Menampilkan ${visibleActivities.length} dari ${activities.length} aktivitas`;
        }
        if (loadMoreBtn) {
            const hasMore = activities.length > S.activitiesDisplayLimit;
            if (loadMoreBtn.classList) loadMoreBtn.classList.toggle("is-hidden", !hasMore);
            if (hasMore) {
                const remaining = activities.length - S.activitiesDisplayLimit;
                const labelSpan = typeof loadMoreBtn.querySelector === "function" ? loadMoreBtn.querySelector("span") : null;
                if (labelSpan) {
                    labelSpan.textContent = `Tampilkan Lebih Banyak (+${Math.min(30, remaining)} dari ${remaining} tersisa)`;
                } else {
                    loadMoreBtn.textContent = `Tampilkan Lebih Banyak (+${Math.min(30, remaining)})`;
                }
            }
        }

        const hz = S.dashboardData ? S.dashboardData.hr_zones_profile : null;
        container.innerHTML = visibleActivities.map(a => {
            const typeBadge = ACTIVITY_TYPE_LABELS[a.activity_type] || a.activity_type || "Aktivitas";
            const iconSvg = ACTIVITY_TYPE_SVG[a.activity_type] || `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>`;
            const distKm = (a.distance_m && a.distance_m > 0) ? `${F.fmtDecimal(a.distance_m / 1000, 2)} km` : "--";
            const durMin = (a.duration_sec && a.duration_sec > 0) ? `${Math.round(a.duration_sec / 60)} mnt` : "--";
            const avgHr = (a.avg_hr && a.avg_hr > 0) ? `${F.fmtInt(a.avg_hr)} bpm` : "--";
            const cal = (a.calories != null && Number(a.calories) > 0) ? `${F.fmtInt(a.calories)} kkal` : "--";
            const isSelected = S.selectedCompareActivityIds.includes(String(a.activity_id));
            const cardSelectedClass = isSelected ? " is-comparing" : "";
            const safeId = F.escapeHtml(a.activity_id);
            const safeName = F.escapeHtml(a.activity_name || "Aktivitas");
            const safeAriaLabel = F.escapeHtml(`Lihat detail ${a.activity_name || typeBadge}`);
            const safeTypeBadge = F.escapeHtml(typeBadge);
            const safeTime = F.escapeHtml(F.formatActivityDateTime(a.start_time_local, a.calendar_date));
            const safeLoc = a.location_name ? ` • ${F.escapeHtml(a.location_name)}` : "";
            const stSum = E.computeActivityStrainSummary(a, null, hz);
            const stTone = toneClassFromToken(stSum.colorToken);
            const strainBadgeHtml = `<span class="act-strain-badge ${stTone}" title="WHOOP Session Strain: ${F.escapeHtml(stSum.strainLevel)}">${F.escapeHtml(F.fmtDecimal(stSum.sessionStrain, 1))} Strain</span>`;

            return `
            <article class="activity-item${cardSelectedClass}" data-activity-id="${safeId}">
                <button type="button" class="act-open-trigger" aria-label="${safeAriaLabel}">
                    <span class="act-head">
                        <span class="act-name">${safeName}</span>
                        <span class="act-badge">${iconSvg}<span>${safeTypeBadge}</span></span>
                    </span>
                    <span class="act-time">${safeTime}${safeLoc} ${strainBadgeHtml}</span>
                    <span class="act-metrics">
                        <span class="act-met-item">
                            <span class="act-met-val">${F.escapeHtml(distKm)}</span>
                            <span class="act-met-lbl">Jarak</span>
                        </span>
                        <span class="act-met-item">
                            <span class="act-met-val">${F.escapeHtml(durMin)}</span>
                            <span class="act-met-lbl">Durasi</span>
                        </span>
                        <span class="act-met-item">
                            <span class="act-met-val">${F.escapeHtml(avgHr)}</span>
                            <span class="act-met-lbl">Avg HR</span>
                        </span>
                        <span class="act-met-item">
                            <span class="act-met-val">${F.escapeHtml(cal)}</span>
                            <span class="act-met-lbl">Kalori</span>
                        </span>
                    </span>
                </button>
                <div class="act-footer">
                    <button type="button"
                            class="act-compare-btn${isSelected ? " active" : ""}"
                            data-activity-id="${safeId}"
                            aria-pressed="${isSelected ? "true" : "false"}"
                            title="${isSelected ? "Batalkan pilihan perbandingan" : "Pilih aktivitas ini untuk dibandingkan"}">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            ${isSelected
                                ? '<polyline points="20 6 9 17 4 12"></polyline>'
                                : '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'}
                        </svg>
                        <span>${isSelected ? "Terpilih" : "Bandingkan"}</span>
                    </button>
                </div>
            </article>
            `;
        }).join("");
    }

    function updateCompareToolbarStatus() {
        const count = S.selectedCompareActivityIds.length;
        const textEl = document.getElementById("compareCounterText");
        if (textEl) textEl.textContent = `Bandingkan: ${count}/2`;
        const clearBtn = document.getElementById("activityClearCompareBtn");
        if (clearBtn && clearBtn.classList) {
            clearBtn.classList.toggle("is-hidden", count === 0);
            if (clearBtn.style && clearBtn.style.display === "none") clearBtn.style.display = "";
        }
    }

    function renderComparePanel() {
        const panel = document.getElementById("activityComparePanel");
        if (!panel) return;

        const activities = (S.dashboardData && Array.isArray(S.dashboardData.activities)) ? S.dashboardData.activities : [];
        // Prune stale IDs if dataset changed
        const validSet = new Set(activities.map(a => String(a.activity_id)));
        const pruned = S.selectedCompareActivityIds.filter(id => validSet.has(String(id)));
        if (pruned.length !== S.selectedCompareActivityIds.length) {
            S.selectedCompareActivityIds = pruned;
            updateCompareToolbarStatus();
        }

        if (S.selectedCompareActivityIds.length < 2) {
            if (panel.classList) panel.classList.add("is-hidden");
            panel.innerHTML = "";
            return;
        }

        const act1 = activities.find(a => String(a.activity_id) === String(S.selectedCompareActivityIds[0]));
        const act2 = activities.find(a => String(a.activity_id) === String(S.selectedCompareActivityIds[1]));
        if (!act1 || !act2) {
            if (panel.classList) panel.classList.add("is-hidden");
            panel.innerHTML = "";
            return;
        }

        const type1 = ACTIVITY_TYPE_LABELS[act1.activity_type] || act1.activity_type || "Aktivitas";
        const type2 = ACTIVITY_TYPE_LABELS[act2.activity_type] || act2.activity_type || "Aktivitas";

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
                val1Str: dist1 > 0 ? `${F.fmtDecimal(dist1, 2)} km` : "--",
                val2Str: dist2 > 0 ? `${F.fmtDecimal(dist2, 2)} km` : "--",
                deltaStr: Math.abs(deltaDist) > 0.01 ? `${deltaDist > 0 ? "+" : ""}${F.fmtDecimal(deltaDist, 2)} km` : "0,00 km (Seri)",
                winner: Math.abs(deltaDist) <= 0.01 ? 0 : (deltaDist > 0 ? 1 : 2)
            },
            {
                name: "Durasi Latihan",
                val1Str: F.formatRaceTime(dur1),
                val2Str: F.formatRaceTime(dur2),
                deltaStr: Math.abs(deltaDur) > 1 ? `${deltaDur > 0 ? "+" : "-"}${F.formatRaceTime(Math.abs(deltaDur))}` : "00:00 (Seri)",
                winner: Math.abs(deltaDur) <= 1 ? 0 : (deltaDur > 0 ? 1 : 2)
            },
            {
                name: "Pace / Laju",
                val1Str: pace1 > 0 ? F.formatPacePerKm(pace1) : (act1.avg_speed_mps ? `${F.fmtDecimal(act1.avg_speed_mps * 3.6, 1)} km/jam` : "--"),
                val2Str: pace2 > 0 ? F.formatPacePerKm(pace2) : (act2.avg_speed_mps ? `${F.fmtDecimal(act2.avg_speed_mps * 3.6, 1)} km/jam` : "--"),
                deltaStr: (pace1 > 0 && pace2 > 0) ? `${Math.abs(Math.round(pace1 - pace2))} dtk/km ${pace1 < pace2 ? "lebih cepat" : (pace1 > pace2 ? "lebih lambat" : "(Seri)")}` : "--",
                winner: (pace1 > 0 && pace2 > 0) ? (pace1 === pace2 ? 0 : (pace1 < pace2 ? 1 : 2)) : 0
            },
            {
                name: "Rata-rata Heart Rate",
                val1Str: avgHr1 > 0 ? `${F.fmtInt(avgHr1)} bpm` : "--",
                val2Str: avgHr2 > 0 ? `${F.fmtInt(avgHr2)} bpm` : "--",
                deltaStr: (avgHr1 > 0 && avgHr2 > 0) ? `${avgHr1 - avgHr2 > 0 ? "+" : ""}${Math.round(avgHr1 - avgHr2)} bpm (Kontekstual)` : "--",
                winner: 0
            },
            {
                name: "Maksimum Heart Rate",
                val1Str: maxHr1 > 0 ? `${F.fmtInt(maxHr1)} bpm` : "--",
                val2Str: maxHr2 > 0 ? `${F.fmtInt(maxHr2)} bpm` : "--",
                deltaStr: (maxHr1 > 0 && maxHr2 > 0) ? `${maxHr1 - maxHr2 > 0 ? "+" : ""}${Math.round(maxHr1 - maxHr2)} bpm (Kontekstual)` : "--",
                winner: 0
            },
            {
                name: "Kalori Terbakar",
                val1Str: cal1 > 0 ? `${F.fmtInt(cal1)} kkal` : "--",
                val2Str: cal2 > 0 ? `${F.fmtInt(cal2)} kkal` : "--",
                deltaStr: `${cal1 - cal2 > 0 ? "+" : ""}${F.fmtInt(cal1 - cal2)} kkal`,
                winner: cal1 === cal2 ? 0 : (cal1 > cal2 ? 1 : 2)
            },
            {
                name: "Aerobic Training Effect",
                val1Str: F.fmtDecimal(aero1, 1),
                val2Str: F.fmtDecimal(aero2, 1),
                deltaStr: `${aero1 - aero2 > 0 ? "+" : ""}${F.fmtDecimal(aero1 - aero2, 1)} poin`,
                winner: aero1 === aero2 ? 0 : (aero1 > aero2 ? 1 : 2)
            },
            {
                name: "Anaerobic Training Effect",
                val1Str: F.fmtDecimal(anaero1, 1),
                val2Str: F.fmtDecimal(anaero2, 1),
                deltaStr: `${anaero1 - anaero2 > 0 ? "+" : ""}${F.fmtDecimal(anaero1 - anaero2, 1)} poin`,
                winner: anaero1 === anaero2 ? 0 : (anaero1 > anaero2 ? 1 : 2)
            }
        ];

        let wins1 = 0, wins2 = 0;
        metrics.forEach(m => { if (m.winner === 1) wins1++; else if (m.winner === 2) wins2++; });

        const summaryText1 = wins1 > wins2 ? `Unggul ${wins1} parameter beban/volume` : (wins1 === wins2 ? "Seimbang" : `${wins1} parameter`);
        const summaryText2 = wins2 > wins1 ? `Unggul ${wins2} parameter beban/volume` : (wins1 === wins2 ? "Seimbang" : `${wins2} parameter`);

        const tableRows = metrics.map(m => {
            const cls1 = m.winner === 1 ? ' class="cell-winner"' : "";
            const cls2 = m.winner === 2 ? ' class="cell-winner"' : "";
            const badgeClass = m.winner === 1 ? "win-a" : (m.winner === 2 ? "win-b" : "tie");
            const verdictText = m.winner === 1 ? "Sesi 1 Unggul" : (m.winner === 2 ? "Sesi 2 Unggul" : "Netral / Seri");
            return `
            <tr>
                <td class="td-metric"><strong>${F.escapeHtml(m.name)}</strong></td>
                <td${cls1}>${F.escapeHtml(m.val1Str)}</td>
                <td class="td-delta"><span class="delta-badge ${badgeClass}">${F.escapeHtml(m.deltaStr)}</span></td>
                <td${cls2}>${F.escapeHtml(m.val2Str)}</td>
                <td class="td-verdict">${F.escapeHtml(verdictText)}</td>
            </tr>
            `;
        }).join("");

        panel.innerHTML = `
            <div class="compare-header">
                <div class="compare-title-group">
                    <span class="compare-tag">Head-to-Head Analytics</span>
                    <h3 class="compare-title">Komparasi Dua Sesi Latihan</h3>
                </div>
                <button type="button" class="compare-close-btn" id="comparePanelCloseBtn" aria-label="Tutup komparasi" title="Tutup komparasi">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                </button>
            </div>
            <div class="compare-cards-row">
                <div class="compare-card compare-card-1">
                    <div class="c-card-badge"><span>${F.escapeHtml(type1)}</span></div>
                    <h4 class="c-card-name">${F.escapeHtml(act1.activity_name || "Aktivitas 1")}</h4>
                    <div class="c-card-date">${F.escapeHtml(F.formatActivityDateTime(act1.start_time_local, act1.calendar_date))}</div>
                    <div class="c-card-summary-score">${F.escapeHtml(summaryText1)}</div>
                </div>
                <div class="compare-vs-badge"><span>VS</span></div>
                <div class="compare-card compare-card-2">
                    <div class="c-card-badge"><span>${F.escapeHtml(type2)}</span></div>
                    <h4 class="c-card-name">${F.escapeHtml(act2.activity_name || "Aktivitas 2")}</h4>
                    <div class="c-card-date">${F.escapeHtml(F.formatActivityDateTime(act2.start_time_local, act2.calendar_date))}</div>
                    <div class="c-card-summary-score">${F.escapeHtml(summaryText2)}</div>
                </div>
            </div>
            <div class="compare-table-wrapper">
                <table class="compare-table" aria-label="Tabel perbandingan metrik latihan">
                    <thead>
                        <tr>
                            <th class="th-metric">Metrik</th>
                            <th class="th-act1">${F.escapeHtml(act1.activity_name || "Sesi 1")}</th>
                            <th class="th-delta">Selisih (Delta)</th>
                            <th class="th-act2">${F.escapeHtml(act2.activity_name || "Sesi 2")}</th>
                            <th class="th-verdict">Keunggulan</th>
                        </tr>
                    </thead>
                    <tbody>${tableRows}</tbody>
                </table>
            </div>
        `;

        if (panel.classList) panel.classList.remove("is-hidden");
        if (panel.style && panel.style.display === "none") panel.style.display = "";

        const closeBtn = document.getElementById("comparePanelCloseBtn");
        if (closeBtn) {
            closeBtn.addEventListener("click", () => {
                S.selectedCompareActivityIds = [];
                updateCompareToolbarStatus();
                renderComparePanel();
                renderActivities();
            });
        }
    }

    function toggleCompareActivity(activityId) {
        const strId = String(activityId);
        const idx = S.selectedCompareActivityIds.indexOf(strId);
        if (idx >= 0) {
            S.selectedCompareActivityIds.splice(idx, 1);
        } else {
            if (S.selectedCompareActivityIds.length >= 2) S.selectedCompareActivityIds.shift();
            S.selectedCompareActivityIds.push(strId);
        }
        updateCompareToolbarStatus();
        renderComparePanel();
        renderActivities();
    }

    // -------------------------------------------------------------------------
    // Activity Detail Modal
    // -------------------------------------------------------------------------
    function getUnifiedHRZoneNumber(hr, hrProfile = null) {
        const val = F.firstFiniteNumber(hr);
        if (val === null || val <= 0) return 0;
        const hz = E.resolveHrZonesProfile(hrProfile);
        if (val < hz.z2Floor) return 1;
        if (val < hz.z3Floor) return 2;
        if (val < hz.z4Floor) return 3;
        if (val < hz.z5Floor) return 4;
        return 5;
    }

    function getHeartRateZoneTag(avgHr, hrProfile = null) {
        const z = getUnifiedHRZoneNumber(avgHr, hrProfile);
        if (z === 0) return "Zona Tidak Tersedia";
        if (z === 1) return "Zona 1 • Pemulihan Aktif";
        if (z === 2) return "Zona 2 • Aerobik Ringan / Fat Burn";
        if (z === 3) return "Zona 3 • Aerobik Sedang / Tempo";
        if (z === 4) return "Zona 4 • Threshold / Ambang Laktat";
        return "Zona 5 • Anaerobik Maksimal";
    }

    function hrValueToBarPercent(hr, hrProfile = null) {
        const val = F.firstFiniteNumber(hr);
        if (val === null || val <= 0) return null;
        const hz = E.resolveHrZonesProfile(hrProfile);
        let pct = 0;
        if (val < hz.z2Floor) pct = Math.max(0, Math.min(1, (val - 80) / Math.max(10, hz.z2Floor - 80))) * 20;
        else if (val < hz.z3Floor) pct = 20 + ((val - hz.z2Floor) / Math.max(1, hz.z3Floor - hz.z2Floor)) * 20;
        else if (val < hz.z4Floor) pct = 40 + ((val - hz.z3Floor) / Math.max(1, hz.z4Floor - hz.z3Floor)) * 20;
        else if (val < hz.z5Floor) pct = 60 + ((val - hz.z4Floor) / Math.max(1, hz.z5Floor - hz.z4Floor)) * 20;
        else pct = 80 + Math.max(0, Math.min(1, (val - hz.z5Floor) / Math.max(10, hz.maxHeartRateUsed - hz.z5Floor))) * 20;
        return Math.max(2, Math.min(98, Number(pct.toFixed(1))));
    }

    function renderModalHRZoneBar(avgHr, maxHr, activity = null, hrProfile = null) {
        const container = document.getElementById("modalHRZoneBar");
        if (!container) return;

        const hz = E.resolveHrZonesProfile(hrProfile);
        const zoneSecs = activity
            ? [1, 2, 3, 4, 5].map(z => Math.max(0, F.firstFiniteNumber(activity[`hr_zone_${z}_sec`], 0)))
            : [0, 0, 0, 0, 0];
        const zoneTotalSec = zoneSecs.reduce((s, v) => s + v, 0);

        const activeZone = getUnifiedHRZoneNumber(avgHr, hz);
        const avgPct = hrValueToBarPercent(avgHr, hz);
        const maxPct = hrValueToBarPercent(maxHr, hz);

        let segsHtml;
        if (zoneTotalSec > 0) {
            segsHtml = [1, 2, 3, 4, 5].map((z, idx) => {
                const sec = zoneSecs[idx];
                const pct = Math.round((sec / zoneTotalSec) * 100);
                const mins = Math.round(sec / 60);
                const widthStyle = pct > 0 ? ` style="flex: ${Math.max(4, pct)} 1 0;"` : ` style="flex: 0 0 0; opacity: 0.25;"`;
                return `<div class="hr-zone-seg z${z}${activeZone === z ? " is-active" : ""}"${widthStyle} title="Z${z}: ${mins} mnt (${pct}%)"></div>`;
            }).join("");
        } else {
            segsHtml = [1, 2, 3, 4, 5].map(z =>
                `<div class="hr-zone-seg z${z}${activeZone === z ? " is-active" : ""}"></div>`
            ).join("");
        }

        const avgMarkerHtml = avgPct !== null
            ? `<div class="hr-zone-marker" style="left: ${avgPct}%;" title="Avg HR: ${Math.round(avgHr)} bpm"></div>`
            : "";
        const maxMarkerHtml = maxPct !== null
            ? `<div class="hr-zone-marker marker-max" style="left: ${maxPct}%;" title="Max HR: ${Math.round(maxHr)} bpm"></div>`
            : "";

        container.innerHTML = `
            <div class="hr-zone-track">
                ${segsHtml}
                ${zoneTotalSec > 0 ? "" : avgMarkerHtml}
                ${zoneTotalSec > 0 ? "" : maxMarkerHtml}
            </div>
            <div class="hr-zone-legend">
                <span>Z1 &lt;${hz.z2Floor}</span>
                <span>Z2 ${hz.z2Floor}–${hz.z3Floor - 1}</span>
                <span>Z3 ${hz.z3Floor}–${hz.z4Floor - 1}</span>
                <span>Z4 ${hz.z4Floor}–${hz.z5Floor - 1}</span>
                <span>Z5 ${hz.z5Floor}+</span>
            </div>
        `;
    }

    function getTrainingEffectInterpretation(teLabel, aerobicScore, anaerobicScore) {
        const rawLabel = (teLabel || "").toUpperCase();
        if (rawLabel === "AEROBIC_BASE") {
            return {
                badgeText: "AEROBIC BASE", badgeClass: "aerobic",
                aerobicHint: "Membangun efisiensi dan daya tahan dasar kardiovaskular",
                anaerobicHint: "Dampak anaerobik minimal",
                description: "Sesi ini membangun kapasitas kardiovaskular dasar dan efisiensi metabolisme lemak, mempercepat regenerasi mitokondria tanpa membebani sistem saraf simpatik."
            };
        }
        if (rawLabel === "RECOVERY") {
            return {
                badgeText: "PEMULIHAN", badgeClass: "recovery",
                aerobicHint: "Memfasilitasi sirkulasi dan pemulihan aktif",
                anaerobicHint: "Bebas dari beban stres neuromuskular",
                description: "Aktivitas berintensitas ringan yang mempercepat pembuangan metabolit otot dan melancarkan aliran darah tanpa menambah akumulasi kelelahan sistemik."
            };
        }
        if (rawLabel === "TEMPO") {
            return {
                badgeText: "TEMPO", badgeClass: "tempo",
                aerobicHint: "Meningkatkan daya tahan kecepatan berkelanjutan",
                anaerobicHint: "Dampak stimulus neuromuskular moderat",
                description: "Latihan intensitas sedang-tinggi yang mengoptimalkan ritme lari dan kapasitas ambang batas aerobik tubuh untuk performa jarak jauh."
            };
        }
        if (rawLabel === "ANAEROBIC_CAPACITY") {
            return {
                badgeText: "KAPASITAS ANAEROBIK", badgeClass: "anaerobic",
                aerobicHint: "Stimulasi sistem kardiopulmonal intensif",
                anaerobicHint: "Toleransi akumulasi laktat & daya ledak tinggi",
                description: "Stimulasi jalur glikolitik yang meningkatkan kapasitas toleransi laktat tubuh, sangat efektif meningkatkan kecepatan puncak dan daya ledak otot."
            };
        }
        if (rawLabel === "VO2_MAX") {
            return {
                badgeText: "VO2 MAX", badgeClass: "vo2max",
                aerobicHint: "Peningkatan volume penyerapan oksigen maksimal",
                anaerobicHint: "Daya tahan laktat tinggi",
                description: "Stimulasi intensitas tinggi di dekat batas kapasitas aerobik yang memicu hipertrofi volume sekuncup jantung dan penyerapan O2 maksimal."
            };
        }
        if (aerobicScore >= 2.5) {
            return {
                badgeText: "PENGEMBANGAN AEROBIK", badgeClass: "aerobic",
                aerobicHint: "Memberikan rangsangan adaptasi kardiovaskular positif",
                anaerobicHint: anaerobicScore > 1.0 ? "Dukungan anaerobik ringan" : "Beban anaerobik terkontrol",
                description: "Sesi olahraga memberikan stimulus efektif untuk memperkuat kapasitas paru, daya pompa jantung, dan ketahanan fisik fungsional."
            };
        }
        if (aerobicScore >= 1.0) {
            return {
                badgeText: "PEMELIHARAAN AEROBIK", badgeClass: "recovery",
                aerobicHint: "Mempertahankan tingkat kebugaran kardio saat ini",
                anaerobicHint: "Tanpa stres anaerobik signifikan",
                description: "Beban kerja optimal untuk menjaga kebugaran dasar dan mobilitas metabolik tanpa menimbulkan risiko kelelahan berlebih."
            };
        }
        return {
            badgeText: "AKTIVITAS RINGAN", badgeClass: "neutral",
            aerobicHint: "Dampak aerobik minimal",
            anaerobicHint: "Tanpa beban anaerobik",
            description: "Aktivitas ringan yang menjaga fleksibilitas fisik dan mobilitas tubuh tanpa memicu stres fisiologis yang berarti."
        };
    }

    function populateActivityModalData(a) {
        const typeBadge = ACTIVITY_TYPE_LABELS[a.activity_type] || a.activity_type || "Aktivitas";
        const iconSvg = ACTIVITY_TYPE_SVG[a.activity_type] || `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>`;
        const hz = S.dashboardData ? S.dashboardData.hr_zones_profile : null;

        const badgeEl = document.getElementById("modalActivityBadge");
        if (badgeEl) badgeEl.innerHTML = `${iconSvg}<span>${F.escapeHtml(typeBadge)}</span>`;

        const titleEl = document.getElementById("modalActivityTitle");
        if (titleEl) titleEl.textContent = a.activity_name || typeBadge;

        const timeEl = document.getElementById("modalActivityTime");
        if (timeEl) timeEl.textContent = F.formatActivityDateTime(a.start_time_local, a.calendar_date);

        const locEl = document.getElementById("modalActivityLocation");
        const locTextEl = document.getElementById("modalLocationText");
        if (locEl && locTextEl) {
            const hasLoc = Boolean(a.location_name && String(a.location_name).trim().length > 0);
            locTextEl.textContent = hasLoc ? String(a.location_name) : "";
            if (locEl.classList) locEl.classList.toggle("is-hidden", !hasLoc);
            if (locEl.style && locEl.style.display === "none") locEl.style.display = "";
        }

        const distEl = document.getElementById("modalValDistance");
        if (distEl) distEl.textContent = (a.distance_m && a.distance_m > 0) ? `${F.fmtDecimal(a.distance_m / 1000, 2)} km` : "--";

        const durEl = document.getElementById("modalValDuration");
        if (durEl) durEl.textContent = F.formatDuration(a.duration_sec);

        const lblPaceEl = document.getElementById("modalLblPace");
        const valPaceEl = document.getElementById("modalValPace");
        if (lblPaceEl && valPaceEl) {
            const paceData = F.formatPaceOrSpeed(a);
            lblPaceEl.textContent = paceData.label;
            valPaceEl.textContent = paceData.value;
        }

        const strainEl = document.getElementById("modalValStrain");
        if (strainEl) {
            const stSum = E.computeActivityStrainSummary(a, null, hz);
            strainEl.textContent = `${F.fmtDecimal(stSum.sessionStrain, 1)} (${stSum.strainLevel})`;
        }

        const calEl = document.getElementById("modalValCalories");
        if (calEl) calEl.textContent = (a.calories && a.calories > 0) ? `${F.fmtInt(a.calories)} kkal` : "--";

        const hrZoneEl = document.getElementById("modalHRZoneTag");
        if (hrZoneEl) hrZoneEl.textContent = getHeartRateZoneTag(a.avg_hr, hz);

        const avgHrEl = document.getElementById("modalValAvgHR");
        if (avgHrEl) avgHrEl.textContent = a.avg_hr ? String(Math.round(Number(a.avg_hr))) : "--";

        const maxHrEl = document.getElementById("modalValMaxHR");
        if (maxHrEl) maxHrEl.textContent = a.max_hr ? String(Math.round(Number(a.max_hr))) : "--";

        renderModalHRZoneBar(a.avg_hr, a.max_hr, a, hz);

        const goalSel = document.getElementById("modalGoalSelect");
        const goalResEl = document.getElementById("modalGoalEvalResult");
        if (goalSel && goalResEl) {
            const defaultGoal = a.activity_type === "strength_training" ? "strength" : "easy_z2";
            goalSel.value = defaultGoal;
            const updateGoalEval = () => {
                const ev = E.evaluateActivityGoal(a, goalSel.value, hz);
                goalResEl.innerHTML = `<strong>${F.escapeHtml(ev.summary)}</strong><div class="modal-goal-advice">${F.escapeHtml(ev.nextSessionAdvice)}</div><div class="modal-goal-source">${F.escapeHtml(ev.dataNote)}</div>`;
            };
            goalSel.onchange = updateGoalEval;
            updateGoalEval();
        }

        const elevEl = document.getElementById("modalValElevation");
        if (elevEl) {
            elevEl.textContent = (a.elevation_gain_m !== null && a.elevation_gain_m !== undefined && !isNaN(Number(a.elevation_gain_m)))
                ? `${F.fmtInt(a.elevation_gain_m)} m`
                : "--";
        }

        const stepsEl = document.getElementById("modalValSteps");
        if (stepsEl) {
            stepsEl.textContent = (a.steps !== null && a.steps !== undefined && !isNaN(Number(a.steps)))
                ? F.fmtInt(a.steps)
                : "--";
        }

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
        if (valAerobicEl) valAerobicEl.textContent = `${F.fmtDecimal(aerobicScore, 1)} / 5,0`;
        const aerobicPct = Math.min(100, Math.max(0, (aerobicScore / 5.0) * 100));
        if (hintAerobicEl) hintAerobicEl.textContent = teInterpretation.aerobicHint;

        const valAnaerobicEl = document.getElementById("modalValAnaerobicTE");
        const barAnaerobicEl = document.getElementById("modalBarAnaerobicTE");
        const hintAnaerobicEl = document.getElementById("modalHintAnaerobicTE");
        if (valAnaerobicEl) valAnaerobicEl.textContent = `${F.fmtDecimal(anaerobicScore, 1)} / 5,0`;
        const anaerobicPct = Math.min(100, Math.max(0, (anaerobicScore / 5.0) * 100));
        if (hintAnaerobicEl) hintAnaerobicEl.textContent = teInterpretation.anaerobicHint;

        const hasRAF = typeof window !== "undefined" && typeof window.requestAnimationFrame === "function";
        const reduced = isReducedMotionActive();
        if (barAerobicEl && barAerobicEl.style) {
            if (reduced || !hasRAF) barAerobicEl.style.width = `${aerobicPct}%`;
            else { barAerobicEl.style.width = "0%"; window.requestAnimationFrame(() => { barAerobicEl.style.width = `${aerobicPct}%`; }); }
        }
        if (barAnaerobicEl && barAnaerobicEl.style) {
            if (reduced || !hasRAF) barAnaerobicEl.style.width = `${anaerobicPct}%`;
            else { barAnaerobicEl.style.width = "0%"; window.requestAnimationFrame(() => { barAnaerobicEl.style.width = `${anaerobicPct}%`; }); }
        }

        const teDescEl = document.getElementById("modalTEDesc");
        if (teDescEl) teDescEl.textContent = teInterpretation.description;
    }

    function getModalActivitySteppingList(activityId) {
        const filtered = getFilteredSortedActivities();
        const idxInFiltered = filtered.findIndex(a => String(a.activity_id) === String(activityId));
        if (idxInFiltered >= 0) return { list: filtered, idx: idxInFiltered };
        const all = (S.dashboardData && Array.isArray(S.dashboardData.activities)) ? S.dashboardData.activities : [];
        return { list: all, idx: all.findIndex(a => String(a.activity_id) === String(activityId)) };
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

    function isActivityModalOpen() {
        const modal = document.getElementById("activityModal");
        return Boolean(modal && (modal.classList.contains("is-open") || modal.classList.contains("active")));
    }

    function openActivityModal(activityId, preserveFocus = false) {
        const modal = document.getElementById("activityModal");
        if (!modal || !S.dashboardData || !S.dashboardData.activities) return;
        const activity = S.dashboardData.activities.find(a => String(a.activity_id) === String(activityId));
        if (!activity) return;

        const alreadyOpen = isActivityModalOpen();
        S.currentModalActivityId = activityId;
        if (!preserveFocus && !alreadyOpen) {
            S.modalPreviousFocus = document.activeElement;
        }

        populateActivityModalData(activity);
        updateModalNavButtons(activityId);

        modal.classList.add("is-open");
        modal.classList.add("active");
        modal.setAttribute("aria-hidden", "false");
        document.body.classList.add("modal-open");

        if (!preserveFocus && !alreadyOpen) {
            const closeBtn = document.getElementById("modalCloseBtn");
            if (closeBtn && typeof closeBtn.focus === "function") {
                setTimeout(() => closeBtn.focus(), 50);
            }
        }
    }

    function stepActivityModal(delta) {
        if (!isActivityModalOpen() || S.currentModalActivityId === null) return;
        const { list, idx } = getModalActivitySteppingList(S.currentModalActivityId);
        if (idx === -1) return;
        const targetIdx = idx + delta;
        if (targetIdx < 0 || targetIdx >= list.length) return;
        const targetActivity = list[targetIdx];
        if (targetActivity) openActivityModal(targetActivity.activity_id, true);
    }

    function closeActivityModal() {
        const modal = document.getElementById("activityModal");
        if (!modal) return;

        modal.classList.remove("is-open");
        modal.classList.remove("active");
        modal.setAttribute("aria-hidden", "true");
        document.body.classList.remove("modal-open");

        if (S.modalPreviousFocus && S.modalPreviousFocus.isConnected && typeof S.modalPreviousFocus.focus === "function") {
            S.modalPreviousFocus.focus();
        } else {
            const escId = S.currentModalActivityId !== null && S.currentModalActivityId !== undefined
                ? F.escapeCssAttr(S.currentModalActivityId)
                : "";
            const fallbackCard = escId ? document.querySelector(`#activitiesGrid [data-activity-id="${escId}"]`) : null;
            const focusTarget = fallbackCard
                ? (typeof fallbackCard.querySelector === "function" ? (fallbackCard.querySelector(".act-open-trigger") || fallbackCard) : fallbackCard)
                : null;
            if (focusTarget && typeof focusTarget.focus === "function") {
                focusTarget.focus();
            } else {
                const grid = document.getElementById("activitiesGrid");
                if (grid && typeof grid.focus === "function") grid.focus();
            }
        }
        S.modalPreviousFocus = null;
        S.currentModalActivityId = null;
    }

    // -------------------------------------------------------------------------
    // Tab 2: AI Coach, What-If Simulator, Diagnostics, Protocols & Weekly Blueprint
    // -------------------------------------------------------------------------
    function applyDiagnosticFilter(filterMode) {
        const grid = document.getElementById("insightsGrid");
        if (!grid || typeof grid.querySelectorAll !== "function") return;
        const cards = grid.querySelectorAll(".insight-card");
        if (!cards) return;
        cards.forEach(card => {
            let visible = true;
            if (filterMode === "high") visible = Boolean(card.classList && card.classList.contains("priority-high"));
            else if (filterMode === "cardio_steps") visible = Boolean(card.dataset && card.dataset.diagGroup === "cardio_steps");
            if (card.classList) card.classList.toggle("is-hidden", !visible);
            if (card.style && card.style.display === "none") card.style.display = "";
        });
    }

    function syncWeeklyBlueprintUI() {
        const cards = document.querySelectorAll(".day-plan-card[data-day-index]");
        if (!cards || cards.length === 0) return;

        const jsDay = new Date().getDay();
        const todayIdx = String(jsDay === 0 ? 7 : jsDay);
        const checks = S.readWeeklyChecks();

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

    function renderAICoachIntelligence(precomputedResult = null) {
        const data = S.dashboardData;
        if (!data) return;

        const allDaysDesc = Array.isArray(data.daily_history) ? data.daily_history : [];
        const acts = Array.isArray(data.activities) ? data.activities : [];
        const hz = E.resolveHrZonesProfile(data.hr_zones_profile);
        let startIdx = 0;
        if (typeof S.selectedCycleDate === "string" && S.selectedCycleDate) {
            const foundIdx = allDaysDesc.findIndex(d => d && d.calendar_date === S.selectedCycleDate);
            if (foundIdx >= 0) startIdx = foundIdx;
        }
        const days = allDaysDesc.slice(startIdx);
        const days30 = days.slice(0, 30);

        const scopeBadgeEl = document.getElementById("coachingDateScopeBadge");
        if (scopeBadgeEl) {
            const endDate = days30[0] && days30[0].calendar_date ? F.formatDateIndonesian(days30[0].calendar_date) : "--";
            const startDate = days30[days30.length - 1] && days30[days30.length - 1].calendar_date ? F.formatDateIndonesian(days30[days30.length - 1].calendar_date) : "--";
            scopeBadgeEl.textContent = `Cakupan analisis Coach: ${days30.length} hari hingga ${endDate} (${startDate} - ${endDate})`;
        }

        let totalSleepSec = 0, sleepCount = 0;
        let totalSleepScore = 0, sleepScoreCount = 0;
        let totalStress = 0, stressCount = 0;
        let totalSleepStress = 0, sleepStressCount = 0;
        let totalAwakeSec = 0, awakeCount = 0;
        let totalWakeBb = 0, wakeBbCount = 0;

        days30.forEach(d => {
            if (!d) return;
            const sm = F.resolveSleepMetrics(d);
            if (sm.hasData && !sm.conflict && sm.actualSec !== null && sm.actualSec > 0) {
                totalSleepSec += sm.actualSec;
                sleepCount++;
            }
            if (d.sleep_score != null && Number.isFinite(Number(d.sleep_score))) {
                totalSleepScore += Number(d.sleep_score);
                sleepScoreCount++;
            }
            if (d.avg_stress != null && Number.isFinite(Number(d.avg_stress)) && Number(d.avg_stress) > 0) {
                totalStress += Number(d.avg_stress);
                stressCount++;
            }
            if (d.avg_sleep_stress != null && Number.isFinite(Number(d.avg_sleep_stress)) && Number(d.avg_sleep_stress) >= 0) {
                totalSleepStress += Number(d.avg_sleep_stress);
                sleepStressCount++;
            }
            if (d.awake_sec != null && Number.isFinite(Number(d.awake_sec)) && Number(d.awake_sec) >= 0) {
                totalAwakeSec += Number(d.awake_sec);
                awakeCount++;
            }
            const wakeBb = F.firstFiniteNumber(d.bb_wake, d.body_battery_max);
            if (wakeBb !== null) {
                totalWakeBb += wakeBb;
                wakeBbCount++;
            }
        });

        const stepVals90 = days
            .slice(0, 90)
            .map(d => (d && d.total_steps != null && Number(d.total_steps) > 0) ? Number(d.total_steps) : null)
            .filter(v => v !== null);
        const minSteps = stepVals90.length > 0 ? Math.min(...stepVals90) : null;
        const maxSteps = stepVals90.length > 0 ? Math.max(...stepVals90) : null;
        const avgSteps90 = stepVals90.length > 0 ? Math.round(stepVals90.reduce((s, v) => s + v, 0) / stepVals90.length) : null;

        const avgSleepHoursNum = sleepCount > 0 ? (totalSleepSec / sleepCount / 3600) : null;
        const avgSleepScore = sleepScoreCount > 0 ? Math.round(totalSleepScore / sleepScoreCount) : null;
        const avgStress = stressCount > 0 ? Math.round(totalStress / stressCount) : null;
        const avgSleepStress = sleepStressCount > 0 ? Math.round(totalSleepStress / sleepStressCount) : null;
        const avgAwakeMin = awakeCount > 0 ? Math.round((totalAwakeSec / awakeCount) / 60) : null;
        const avgWakeBb = wakeBbCount > 0 ? Math.round(totalWakeBb / wakeBbCount) : null;

        const avgSleepElem = document.getElementById("avgSleepHoursStat");
        if (avgSleepElem) avgSleepElem.textContent = sleepCount > 0 ? F.formatDurationJamMenit(totalSleepSec / sleepCount) : "--";

        const sleepBadge = document.getElementById("sleepQualityBadge");
        if (sleepBadge) {
            if (avgSleepHoursNum === null) {
                sleepBadge.textContent = "--";
                sleepBadge.className = "q-status status-warning";
            } else if (avgSleepHoursNum >= 7.5) {
                sleepBadge.textContent = "Target Tercapai";
                sleepBadge.className = "q-status status-success";
            } else {
                const deficit = Math.max(0.1, 7.5 - avgSleepHoursNum);
                sleepBadge.textContent = `Perlu +${F.fmtDecimal(deficit, 1)} Jam`;
                sleepBadge.className = "q-status status-warning";
            }
        }

        const perf = data.performance_metrics || {};
        const fageDetails = (perf.details && perf.details.fitness_age) ? perf.details.fitness_age : {};
        const comp = fageDetails.components || {};
        const vMin = F.firstFiniteNumber(comp.vigorousMinutesAvg && comp.vigorousMinutesAvg.value);
        const vTarget = Math.round(F.firstFiniteNumber(comp.vigorousMinutesAvg && comp.vigorousMinutesAvg.targetValue, 75));
        const vDays = F.firstFiniteNumber(comp.vigorousDaysAvg && comp.vigorousDaysAvg.value);
        const vDaysTarget = Math.round(F.firstFiniteNumber(comp.vigorousDaysAvg && comp.vigorousDaysAvg.targetValue, 3));

        const vElem = document.getElementById("vigorousMinStat");
        if (vElem) vElem.textContent = vMin !== null ? `${Math.round(vMin)} Min / Mgg` : "--";

        const vBadge = document.getElementById("vigorousTargetBadge");
        if (vBadge) {
            if (vMin === null) {
                vBadge.textContent = "--";
                vBadge.className = "q-status status-warning";
            } else if (vMin >= vTarget) {
                vBadge.textContent = "Target Tercapai";
                vBadge.className = "q-status status-success";
            } else {
                vBadge.textContent = `Target ${vTarget} Min`;
                vBadge.className = "q-status status-warning";
            }
        }

        const vo2Val = F.firstFiniteNumber(perf.vo2_max_run);
        const vo2Elem = document.getElementById("vo2MaxStat");
        if (vo2Elem) vo2Elem.textContent = vo2Val !== null ? `${F.fmtDecimal(vo2Val, 1)} ml/kg/min` : "--";

        const vo2Badge = document.getElementById("vo2CategoryBadge");
        if (vo2Badge) {
            if (vo2Val === null) { vo2Badge.textContent = "--"; vo2Badge.className = "q-status status-warning"; }
            else if (vo2Val >= 52) { vo2Badge.textContent = "Kategori Unggul"; vo2Badge.className = "q-status status-success"; }
            else if (vo2Val >= 46) { vo2Badge.textContent = "Kategori Bagus"; vo2Badge.className = "q-status status-success"; }
            else { vo2Badge.textContent = "Cukup Baik"; vo2Badge.className = "q-status status-warning"; }
        }

        const latestDay = days.find(d => d && (d.total_steps !== null || d.resting_hr !== null)) || days[0] || null;
        const sleepDay = days.find(d => d && d.sleep_score !== null && d.sleep_score !== undefined) || latestDay;
        const rhrDay = days.find(d => d && d.resting_hr !== null && d.resting_hr !== undefined) || latestDay;
        const latestRhr = rhrDay && rhrDay.resting_hr != null ? Number(rhrDay.resting_hr) : null;

        const rhrVals30 = days30.map(d => F.firstFiniteNumber(d && d.resting_hr)).filter(v => v !== null && v > 0);
        const rhrMin30 = rhrVals30.length > 0 ? Math.min(...rhrVals30) : null;
        const rhrMax30 = rhrVals30.length > 0 ? Math.max(...rhrVals30) : null;

        const rhrStatEl = document.getElementById("rhrStat");
        if (rhrStatEl) {
            rhrStatEl.textContent = (latestRhr !== null && !isNaN(latestRhr)) ? `${F.fmtInt(latestRhr)} BPM` : "--";
        }
        const rhrBadge = document.getElementById("rhrStatusBadge");
        if (rhrBadge) {
            if (latestRhr === null || isNaN(latestRhr)) { rhrBadge.textContent = "--"; rhrBadge.className = "q-status status-warning"; }
            else if (latestRhr <= 58) { rhrBadge.textContent = "Sangat Sehat"; rhrBadge.className = "q-status status-success"; }
            else if (latestRhr <= 65) { rhrBadge.textContent = "Normal Baik"; rhrBadge.className = "q-status status-success"; }
            else { rhrBadge.textContent = "Perlu Pemulihan"; rhrBadge.className = "q-status status-warning"; }
        }

        const analytics = precomputedResult || S.latestAnalyticsResult;
        const activeCycleDt = S.resolveActiveCycleDate(analytics);
        const engineRecLatest = (analytics && analytics.recovery)
            ? ((activeCycleDt && analytics.recovery.byDate && analytics.recovery.byDate[activeCycleDt]) || analytics.recovery.latest)
            : null;

        const clampScore = (v) => Math.max(0, Math.min(100, v));
        const sleepVal = sleepDay && sleepDay.sleep_score != null ? Number(sleepDay.sleep_score) : null;
        const bbVal = latestDay ? F.firstFiniteNumber(latestDay.body_battery_max, latestDay.body_battery_latest) : null;

        let readiness = null;
        if (days.length > 0 && engineRecLatest && engineRecLatest.score !== null && engineRecLatest.score !== undefined && Number.isFinite(Number(engineRecLatest.score))) {
            readiness = clampScore(Math.round(Number(engineRecLatest.score)));
        } else if (days.length > 0 && !(sleepVal === null && bbVal === null && latestRhr === null)) {
            const sleepComp = sleepVal !== null && !isNaN(sleepVal) ? clampScore(sleepVal) : 60;
            const bbComp = bbVal !== null && !isNaN(bbVal) ? clampScore(bbVal) : 60;
            const rhrComp = latestRhr !== null && !isNaN(latestRhr) ? clampScore(Math.round(100 - (latestRhr - 45) * 2.5)) : 80;
            readiness = clampScore(Math.round(0.40 * sleepComp + 0.35 * bbComp + 0.25 * rhrComp));
        }

        const readinessEl = document.getElementById("readinessScoreVal") || document.getElementById("readinessScore");
        if (readinessEl) {
            if (readiness !== null) {
                if (readinessEl.dataset) readinessEl.dataset.target = String(readiness);
                readinessEl.textContent = String(readiness);
            } else {
                if (readinessEl.dataset) readinessEl.dataset.target = "";
                readinessEl.textContent = "--";
            }
        }

        const readinessRingEl = document.getElementById("readinessRing");
        if (readinessRingEl && readinessRingEl.style && engineRecLatest && engineRecLatest.zone) {
            const zHex = engineRecLatest.zone.colorToken
                ? hexFromColorToken(engineRecLatest.zone.colorToken)
                : (C.isWhoopDarkTheme() ? C.getThemePalette().pine : (engineRecLatest.zone.hex || "#135e42"));
            readinessRingEl.style.borderTopColor = zHex;
            readinessRingEl.style.borderRightColor = zHex;
        }

        const readinessBadge = document.getElementById("readinessBadge");
        if (readinessBadge) {
            if (engineRecLatest && engineRecLatest.zone && engineRecLatest.score !== null) {
                readinessBadge.textContent = engineRecLatest.zone.label;
                if (readinessBadge.classList) {
                    readinessBadge.classList.remove("tone-pine", "tone-ochre", "tone-oxblood", "tone-fjord");
                    readinessBadge.classList.add(`tone-${engineRecLatest.zone.zone || "pine"}`);
                }
            } else if (readiness === null) {
                readinessBadge.textContent = "Kalibrasi";
            } else if (readiness >= 80) {
                readinessBadge.textContent = "Kondisi Prima: Siap Latihan Intensif";
            } else if (readiness >= 60) {
                readinessBadge.textContent = "Kondisi Baik: Adaptasi Aktif";
            } else {
                readinessBadge.textContent = "Prioritaskan Pemulihan & Tidur";
            }
        }

        const readinessDateEl = document.getElementById("readinessDate");
        if (readinessDateEl) {
            readinessDateEl.textContent = (latestDay && latestDay.calendar_date)
                ? `Analisis ${F.formatDateIndo(latestDay.calendar_date)}`
                : "Menunggu Data Sinkronisasi";
        }

        const liveFageInt = perf.fitness_age != null && Number.isFinite(Number(perf.fitness_age))
            ? Math.round(Number(perf.fitness_age))
            : null;
        const verdictTitleEl = document.getElementById("verdictTitle");
        if (verdictTitleEl) {
            if (days.length === 0 || readiness === null) verdictTitleEl.textContent = "Kalibrasi Data Telemetri Harian Garmin";
            else if (readiness >= 80) verdictTitleEl.textContent = "Kesiapan Optimal, Maksimalkan Stimulus Aerobik & Kekuatan";
            else if (readiness >= 60) verdictTitleEl.textContent = "Pondasi Kardiovaskular Solid, Fokus Konsistensi Tidur & Zona 2";
            else verdictTitleEl.textContent = "Energi Pemulihan Menurun, Prioritaskan Tidur & Active Recovery";
        }

        const verdictDescEl = document.getElementById("verdictDesc");
        if (verdictDescEl) {
            if (days.length === 0) {
                verdictDescEl.textContent = "Belum ada catatan riwayat harian yang tersinkronisasi untuk menyusun rekomendasi AI Coach.";
            } else {
                const rhrText = latestRhr !== null && !isNaN(latestRhr) ? `${Math.round(latestRhr)} bpm` : "--";
                const fageText = liveFageInt !== null ? `${liveFageInt} tahun` : "--";
                const sleepText = avgSleepHoursNum !== null ? `${F.fmtDecimal(avgSleepHoursNum, 1)} jam` : "--";
                const vigText = vMin !== null ? `${Math.round(vMin)} menit/minggu` : "--";
                verdictDescEl.textContent = `Resting Heart Rate tercatat di ${rhrText} dengan Fitness Age ${fageText}. Rata-rata tidur 30 hari berada di ${sleepText} dan intensitas vigorous ${vigText}; jaga konsistensi tidur di atas 7 jam untuk mendongkrak Body Battery pagi.`;
            }
        }

        const simStressHintEl = document.getElementById("simStressAvgHint");
        if (simStressHintEl) {
            simStressHintEl.textContent = avgStress !== null ? `25 (Rata-rata Anda: ${avgStress})` : "25 (Rata-rata Anda: --)";
        }

        // Dynamic Diagnostic Cards + [data-dynamic] targets
        const setEl = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };

        if (avgSleepScore !== null) {
            const qual = avgSleepScore >= 75 ? "Baik" : (avgSleepScore >= 60 ? "Fair" : "Fair/Poor");
            setEl("diagSleepMetric", `Rata-rata Skor: ${avgSleepScore} (${qual})`);
        } else {
            setEl("diagSleepMetric", "Rata-rata Skor: --");
        }
        setEl("diagSleepAvg", avgSleepHoursNum !== null ? `${F.fmtDecimal(avgSleepHoursNum, 1)} Jam (Target: 7,5 Jam)` : "--");
        setEl("diagSleepStress", avgSleepStress !== null ? `${F.fmtInt(avgSleepStress)} (Target: < 15)` : "--");
        setEl("diagSleepImpact", avgWakeBb !== null ? `BB bangun rata-rata ${F.fmtInt(avgWakeBb)}/100` : "Menunggu data BB bangun");
        setEl("diagSleepBody", avgSleepHoursNum !== null
            ? `Rata-rata tidur 30 hari tercatat ${F.fmtDecimal(avgSleepHoursNum, 1)} jam${avgAwakeMin !== null ? ` dengan durasi terjaga (awake) ${F.fmtInt(avgAwakeMin)} menit` : ""}. Pengisian Body Battery saat bangun berada di rata-rata ${avgWakeBb !== null ? F.fmtInt(avgWakeBb) : "--"}/100.`
            : "Menunggu data tidur 30 hari untuk menyusun analisis arsitektur tidur.");

        setEl("diagStepsMetric", (minSteps !== null && maxSteps !== null) ? `Variansi: ${F.fmtInt(minSteps)} s/d ${F.fmtInt(maxSteps)}` : "Variansi: --");
        setEl("diagStepsRange", (minSteps !== null && maxSteps !== null) ? `${F.fmtInt(minSteps)} - ${F.fmtInt(maxSteps)} langkah` : "--");
        setEl("diagStepsPeak", maxSteps !== null ? `${F.fmtInt(maxSteps)} langkah` : "--");
        setEl("diagStepsImpact", avgSteps90 !== null ? `Rata-rata 90H: ${F.fmtInt(avgSteps90)} langkah/hari` : "--");
        setEl("diagStepsBody", (minSteps !== null && maxSteps !== null)
            ? `Rentang langkah 90 hari Anda bergerak dari ${F.fmtInt(minSteps)} hingga ${F.fmtInt(maxSteps)} langkah (rata-rata ${F.fmtInt(avgSteps90)}/hari). Menjaga lantai minimum (step floor) membantu kestabilan energi harian.`
            : "Menunggu riwayat langkah harian untuk analisis variansi NEAT.");

        setEl("diagVigorousMetric", vMin !== null ? `${Math.round(vMin)} / ${vTarget} Menit` : "-- / -- Menit");
        setEl("diagVigorousDays", vDays !== null ? `${F.fmtDecimal(vDays, 1)} hari (Target: ${vDaysTarget} hari)` : "--");
        setEl("diagVigorousMins", vMin !== null ? `${Math.round(vMin)} mnt (Target: ${vTarget} mnt)` : "--");
        setEl("diagVigorousImpact", vo2Val !== null ? `VO2 Max saat ini: ${F.fmtDecimal(vo2Val, 1)} ml/kg/min` : "--");
        setEl("diagVigorousBody", vMin !== null
            ? `Data Fitness Age mencatat rata-rata ${vDays !== null ? F.fmtDecimal(vDays, 1) : "--"} hari/minggu dan ${Math.round(vMin)} menit intensif/minggu (target Garmin ${vDaysTarget} hari & ${vTarget} menit).`
            : "Menunggu metrik intensitas tinggi mingguan dari Garmin.");

        const runActs = acts.filter(a => a && a.activity_type === "running");
        const runDists = runActs.map(a => Number(a.distance_m) || 0).filter(v => v > 0);
        const runHrs = runActs.map(a => Number(a.avg_hr) || 0).filter(v => v > 0);
        const longestRunKm = runDists.length > 0 ? (Math.max(...runDists) / 1000) : null;
        const avgRunDistKm = runDists.length > 0 ? ((runDists.reduce((s, v) => s + v, 0) / runDists.length) / 1000) : null;
        const avgRunHr = runHrs.length > 0 ? Math.round(runHrs.reduce((s, v) => s + v, 0) / runHrs.length) : null;
        const domRunZone = avgRunHr !== null ? getUnifiedHRZoneNumber(avgRunHr, hz) : 0;

        setEl("diagRunMetric", avgRunHr !== null ? `Avg HR Lari: ${avgRunHr} bpm` : "Belum ada data lari");
        setEl("diagRunLongest", longestRunKm !== null ? `${F.fmtDecimal(longestRunKm, 2)} km` : "--");
        setEl("diagRunZone", domRunZone > 0 ? `Zona ${domRunZone} (Avg ${avgRunHr} bpm)` : "--");
        setEl("diagRunImpact", `${runActs.length} sesi lari tercatat`);
        setEl("diagRunBody", runActs.length > 0
            ? `Dari ${runActs.length} sesi lari tercatat, jarak rata-rata adalah ${avgRunDistKm !== null ? F.fmtDecimal(avgRunDistKm, 2) : "--"} km dengan rata-rata detak jantung ${avgRunHr !== null ? avgRunHr + " bpm" : "--"}. Targetkan porsi Zona 2 (${hz.z2Floor}–${hz.z3Floor - 1} bpm) untuk fondasi aerobik menuju 5K Sub-25m.`
            : "Belum ada sesi lari yang tercatat untuk analisis distribusi zona aerobik.");

        // Protocol Cards dynamic ranges
        setEl("protoZone2Range", `${hz.z2Floor}–${hz.z3Floor - 1} bpm`);
        setEl("protoZone4Range", `${hz.z4Floor}–${hz.z5Floor - 1} bpm`);
        setEl("protoRhrRange", (rhrMin30 !== null && rhrMax30 !== null)
            ? `${Math.round(rhrMin30)}–${Math.round(rhrMax30)} bpm`
            : (latestRhr !== null ? `${Math.round(latestRhr)} bpm` : "--"));

        // Dynamic Weekly Blueprint details when [data-dynamic="blueprint-day-N"] exists
        const stepFloor = avgSteps90 !== null ? Math.max(5000, Math.min(7500, Math.round(avgSteps90 / 500) * 500)) : F.DEFAULT_STEP_GOAL;
        const blueprintCopy = {
            1: `30 Menit Easy Run (HR ${hz.z2Floor}–${hz.z3Floor - 1} bpm) + ${F.fmtInt(stepFloor)} langkah harian.`,
            2: "20 Menit Strength Latihan Beban Tubuh / Dumbbell + Jalan Pasca Makan.",
            3: `Jalan Kaki Santai ${F.fmtInt(stepFloor)} langkah + Sesi Garmin Breathwork 5 menit.`,
            4: `Warmup + 4x 400m Lari Cepat (HR ${hz.z4Floor}–${hz.z5Floor - 1} bpm) + Cooldown (Total 25-30m).`,
            5: `15 Menit Mobility & Core + ${F.fmtInt(stepFloor)} langkah harian.`,
            6: `45-60 Menit Lari Santai Progresif (HR Zona 2: ${hz.z2Floor}–${hz.z3Floor - 1} bpm).`,
            7: `Tidur berkualitas 7,5–8 jam + Jalan santai ringan ${F.fmtInt(F.DEFAULT_STEP_GOAL)} langkah.`
        };
        for (let dIdx = 1; dIdx <= 7; dIdx++) {
            const el = document.querySelector(`[data-dynamic="blueprint-day-${dIdx}"]`);
            if (el) el.textContent = blueprintCopy[dIdx];
        }

        applyDiagnosticFilter(S.diagnosticFilterMode);
        syncWeeklyBlueprintUI();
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
        if (bbValEl) bbValEl.textContent = String(projectedBB);
        const bbBarEl = document.getElementById("simBBProgressBar");
        if (bbBarEl && bbBarEl.style) bbBarEl.style.width = `${projectedBB}%`;
        const bbDescEl = document.getElementById("simBBDescription");
        if (bbDescEl) {
            const chargedPts = Math.max(0, projectedBB - 18);
            bbDescEl.textContent = `Pengisian energi +${chargedPts} poin (laju ${F.fmtDecimal(rechargeRate, 1)} pt/jam). ${projectedBB >= 80 ? "Cadangan melimpah untuk aktivitas penuh." : (projectedBB >= 60 ? "Kapasitas energi memadai untuk hari kerja normal." : "Cadangan terbatas, hindari kelelahan berlebih.")}`;
        }

        const rValEl = document.getElementById("simProjectedReadiness");
        if (rValEl) rValEl.textContent = String(projectedReadiness);
        const rBarEl = document.getElementById("simReadinessProgressBar");
        if (rBarEl && rBarEl.style) rBarEl.style.width = `${projectedReadiness}%`;
        const rDescEl = document.getElementById("simReadinessDescription");
        if (rDescEl) {
            rDescEl.textContent = projectedReadiness >= 80
                ? "Kesiapan sistem saraf dan kardiovaskular sangat optimal untuk menyerap beban latihan baru."
                : (projectedReadiness >= 65 ? "Tingkat pemulihan memadai untuk sesi aerobik adaptif dan rutinitas aktif." : "Sistem saraf parasimpatis membutuhkan pemulihan tambahan; prioritaskan istirahat.");
        }

        const verdictEl = document.getElementById("simCoachingVerdict");
        if (verdictEl) {
            let badgeClass = "badge-good";
            let verdictText = "Baik: Rekomendasi Lari Aerobik Zona 2";
            if (projectedReadiness >= 85) { badgeClass = "badge-optimal"; verdictText = "Optimal: Siap Latihan Intensif & Long Run"; }
            else if (projectedReadiness >= 70) { badgeClass = "badge-good"; verdictText = "Baik: Rekomendasi Lari Aerobik Zona 2"; }
            else if (projectedReadiness >= 50) { badgeClass = "badge-moderate"; verdictText = "Moderat: Batasi ke Jalan Santai / Mobility"; }
            else { badgeClass = "badge-critical"; verdictText = "Kritis: Istirahat Penuh & Prioritas Tidur"; }
            verdictEl.className = `sim-verdict-badge ${badgeClass}`;
            verdictEl.innerHTML = `<span class="verdict-dot"></span><span class="verdict-text">${F.escapeHtml(verdictText)}</span>`;
        }
    }

    // -------------------------------------------------------------------------
    // Tab 3: Performance, Race Predictions, Race Pace Calculator, PRs & Badges
    // -------------------------------------------------------------------------
    function renderSportDistribution(activities) {
        const container = document.getElementById("sportDistributionList");
        if (!container) return;
        if (!activities || activities.length === 0) {
            container.innerHTML = `<div class="section-subtitle">Belum ada aktivitas tercatat.</div>`;
            return;
        }

        const pal = C.getThemePalette();
        const hz = E.resolveHrZonesProfile(S.dashboardData ? S.dashboardData.hr_zones_profile : null);
        const totalSessions = activities.length;
        const sportStats = new Map();
        const zoneCounts = [0, 0, 0, 0, 0];
        let totalHrSessions = 0;

        activities.forEach(a => {
            const key = a.activity_type || "other";
            if (!sportStats.has(key)) sportStats.set(key, { key, count: 0, sec: 0, cal: 0 });
            const entry = sportStats.get(key);
            entry.count += 1;
            entry.sec += Number(a.duration_sec) || 0;
            entry.cal += Number(a.calories) || 0;

            const z = getUnifiedHRZoneNumber(a.avg_hr, hz);
            if (z >= 1 && z <= 5) {
                zoneCounts[z - 1] += 1;
                totalHrSessions += 1;
            }
        });

        const sortedSports = Array.from(sportStats.values()).sort((a, b) => b.count - a.count);
        const sportsHtml = sortedSports.map(s => {
            const label = ACTIVITY_TYPE_LABELS[s.key] || s.key;
            const color = pal.sportColors[s.key] || pal.textMuted;
            const pct = Math.round((s.count / totalSessions) * 100);
            const hrs = F.fmtDecimal(s.sec / 3600, 1);
            const cal = F.fmtInt(s.cal);
            return `
                <div class="sport-dist-item">
                    <div class="sport-dist-row">
                        <span class="sport-dist-name">${F.escapeHtml(label)}</span>
                        <span class="sport-dist-meta">${F.escapeHtml(String(s.count))} sesi (${F.escapeHtml(String(pct))}%) • ${F.escapeHtml(hrs)} jam • ${F.escapeHtml(cal)} kkal</span>
                    </div>
                    <div class="sport-dist-track">
                        <div class="sport-dist-fill" style="width: ${pct}%; background: ${F.escapeHtml(color)};"></div>
                    </div>
                </div>
            `;
        }).join("");

        const dynamicZoneLabels = [
            `Z1 <${hz.z2Floor}`,
            `Z2 ${hz.z2Floor}–${hz.z3Floor - 1}`,
            `Z3 ${hz.z3Floor}–${hz.z4Floor - 1}`,
            `Z4 ${hz.z4Floor}–${hz.z5Floor - 1}`,
            `Z5 ${hz.z5Floor}+`
        ];

        const hrRowsHtml = zoneDefs.map((zd, idx) => {
            const cnt = zoneCounts[idx];
            const pct = totalHrSessions > 0 ? Math.round((cnt / totalHrSessions) * 100) : 0;
            const barColor = pal.isDark ? pal.hrZones[idx] : zd.color;
            const lbl = S.dashboardData && S.dashboardData.hr_zones_profile ? dynamicZoneLabels[idx] : zd.label;
            return `
                <div class="hrz-dist-row">
                    <span>${F.escapeHtml(lbl)}</span>
                    <div class="sport-dist-track">
                        <div class="sport-dist-fill" style="width: ${pct}%; background: ${F.escapeHtml(barColor)};"></div>
                    </div>
                    <span>${F.escapeHtml(String(cnt))} (${F.escapeHtml(String(pct))}%)</span>
                </div>
            `;
        }).join("");

        container.innerHTML = `
            ${sportsHtml}
            <div class="hr-zone-dist-block">
                <span class="hr-zone-dist-title">Distribusi Sesi per Zona HR (Avg HR)</span>
                <div class="hr-zone-dist-bars">${hrRowsHtml}</div>
            </div>
        `;
    }

    function renderTrainingAnalytics() {
        if (!S.dashboardData) return;
        const acts = Array.isArray(S.dashboardData.activities) ? S.dashboardData.activities : [];
        C.renderTrainingLoadScatterChart(acts);
        renderSportDistribution(acts);
    }

    function renderPerformanceTab() {
        const data = S.dashboardData;
        if (!data) return;

        const perf = data.performance_metrics || {};
        const fageDetails = (perf.details && perf.details.fitness_age) ? perf.details.fitness_age : {};
        const comp = fageDetails.components || {};
        const days = Array.isArray(data.daily_history) ? data.daily_history : [];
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
            ? F.fmtDecimal(Number(comp.bmi.value), 1)
            : null;
        const compRhr = comp.rhr && comp.rhr.value != null && Number.isFinite(Number(comp.rhr.value))
            ? Math.round(Number(comp.rhr.value))
            : (latestRhrDay && latestRhrDay.resting_hr != null ? Math.round(Number(latestRhrDay.resting_hr)) : null);

        const fageElem = document.getElementById("perfFitnessAge");
        if (fageElem) fageElem.textContent = fageInt !== null ? String(fageInt) : "--";
        const headerFage = document.getElementById("headerFitnessAge");
        if (headerFage) headerFage.textContent = fageInt !== null ? `Fitness Age ${fageInt} th` : "Fitness Age --";

        const vo2Elem = document.getElementById("perfVO2Max");
        if (vo2Elem) vo2Elem.textContent = perf.vo2_max_run != null ? F.fmtDecimal(perf.vo2_max_run, 1) : "--";

        const potElem = document.getElementById("perfPotentialAge");
        if (potElem) potElem.textContent = potentialAge !== null ? F.fmtDecimal(potentialAge, 1) : "--";

        const heroHeadingEl = document.getElementById("perfHeroHeading") || document.querySelector("#tab-performance .hero-heading");
        if (heroHeadingEl) {
            if (chronoAge !== null && fageInt !== null) {
                const diff = chronoAge - fageInt;
                if (diff > 0) heroHeadingEl.textContent = `${diff} Tahun Lebih Muda dari Usia Asli`;
                else if (diff === 0) heroHeadingEl.textContent = `Seimbang dengan Usia Kronologis (${chronoAge} Tahun)`;
                else heroHeadingEl.textContent = `${Math.abs(diff)} Tahun di Atas Usia Kronologis`;
            } else {
                heroHeadingEl.textContent = "Profil Usia Kebugaran Garmin";
            }
        }

        const heroSubEl = document.getElementById("perfHeroSubtext") || document.querySelector("#tab-performance .hero-subtext");
        if (heroSubEl) {
            const cAgeStr = chronoAge !== null ? `${chronoAge} Tahun` : "--";
            const fAgeStr = fageInt !== null ? `${fageInt} Tahun` : "--";
            const bmiStr = bmiVal !== null ? F.escapeHtml(bmiVal) : "--";
            const rhrStr = compRhr !== null ? `${compRhr} bpm` : "--";
            heroSubEl.innerHTML = `Usia Kronologis: <strong>${F.escapeHtml(cAgeStr)}</strong> • Fitness Age: <strong>${F.escapeHtml(fAgeStr)}</strong> • BMI: <strong>${bmiStr}</strong> • Resting HR: <strong>${F.escapeHtml(rhrStr)}</strong>. Kebugaran kardio Anda terpantau secara dinamis.`;
        }

        const setElText = (id, text) => {
            const el = document.getElementById(id);
            if (el) el.textContent = text;
        };

        const races = [
            { key: "predicted_time_5k_sec", dist: 5.0, timeId: "pred5KTime", paceId: "pred5KPace" },
            { key: "predicted_time_10k_sec", dist: 10.0, timeId: "pred10KTime", paceId: "pred10KPace" },
            { key: "predicted_time_half_marathon_sec", dist: 21.0975, timeId: "predHMTime", paceId: "predHMPace" },
            { key: "predicted_time_marathon_sec", dist: 42.195, timeId: "predMTime", paceId: "predMPace" }
        ];
        races.forEach(r => {
            const sec = F.firstFiniteNumber(perf[r.key]);
            if (sec !== null && sec > 0) {
                setElText(r.timeId, F.formatPredictionTime(sec));
                setElText(r.paceId, `Pace Est: ${F.formatPacePerKm(sec / r.dist)}`);
            } else {
                setElText(r.timeId, "--:--");
                setElText(r.paceId, "Pace Est: --:-- /km");
            }
        });

        // PRs Grid
        const prsContainer = document.getElementById("prsGrid");
        const prsList = Array.isArray(data.personal_records) ? data.personal_records : [];
        const activityIdsSet = new Set((data.activities || []).map(a => String(a.activity_id)));
        if (prsContainer) {
            if (prsList.length === 0) {
                prsContainer.innerHTML = `<div class="section-subtitle">Belum ada catatan Personal Record tersimpan.</div>`;
            } else {
                prsContainer.innerHTML = prsList.map(pr => {
                    let displayVal = pr.formatted_value || pr.value;
                    if (pr.pr_type_name && pr.pr_type_name.includes("Lari") && !pr.pr_type_name.includes("Jarak")) {
                        displayVal = F.formatPredictionTime(pr.value);
                    } else if (pr.pr_type_name && pr.pr_type_name.includes("Jarak")) {
                        displayVal = `${F.fmtDecimal(pr.value / 1000, 2)} km`;
                    } else if (pr.pr_type_name && pr.pr_type_name.includes("Langkah")) {
                        displayVal = `${F.fmtInt(pr.value)} langkah`;
                    } else if (pr.pr_type_name && pr.pr_type_name.includes("Streak")) {
                        displayVal = `${F.fmtInt(pr.value)} hari`;
                    } else if (pr.pr_type_name && pr.pr_type_name.includes("Elevasi")) {
                        displayVal = (pr.value != null && !isNaN(Number(pr.value))) ? `${F.fmtInt(pr.value)} m` : "--";
                    }

                    const dt = pr.pr_date ? F.formatDateIndo(String(pr.pr_date).slice(0, 10)) : "";
                    const actIdStr = (pr.activity_id != null && Number(pr.activity_id) > 0) ? String(pr.activity_id) : "";
                    const isLinked = Boolean(actIdStr && activityIdsSet.has(actIdStr));
                    const clickableAttrs = isLinked
                        ? ` data-activity-id="${F.escapeHtml(actIdStr)}" role="button" tabindex="0" aria-label="${F.escapeHtml(`Lihat detail sesi untuk ${pr.pr_type_name || "Personal Record"}`)}"`
                        : "";
                    const actionHintHtml = isLinked
                        ? `<div class="pr-action-hint"><span>Lihat Detail Sesi</span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></div>`
                        : "";

                    return `
                    <div class="pr-card${isLinked ? " is-clickable" : ""}"${clickableAttrs}>
                        <div class="pr-title">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.45 1-1 1H7.5"/><path d="M14 14.66V17c0 .55.45 1 1 1h1.5"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>
                            <span>${F.escapeHtml(pr.pr_type_name || "Personal Record")}</span>
                        </div>
                        <div class="pr-value">${F.escapeHtml(displayVal)}</div>
                        <div class="pr-date">${F.escapeHtml(dt)} ${pr.activity_name ? "• " + F.escapeHtml(pr.activity_name) : ""}</div>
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
                    if (card && card.dataset && card.dataset.activityId) openActivityModal(card.dataset.activityId);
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

        renderTrainingAnalytics();

        const badgesList = Array.isArray(data.badges) ? data.badges : [];
        const totalBadgePts = badgesList.reduce((s, b) => s + (Number(b && b.badge_points) || 0), 0);
        const badgesTitleEl = document.getElementById("badgesSectionTitle");
        if (badgesTitleEl) {
            badgesTitleEl.textContent = badgesList.length > 0
                ? `Koleksi Badge Pencapaian (${F.fmtInt(badgesList.length)} Badge • ${F.fmtInt(totalBadgePts)} Poin)`
                : "Koleksi Badge Pencapaian (0 Badge)";
        }

        const badgesContainer = document.getElementById("badgesGrid");
        if (badgesContainer) {
            if (badgesList.length === 0) {
                badgesContainer.innerHTML = `<div class="section-subtitle">Belum ada badge pencapaian tersimpan.</div>`;
            } else {
                badgesContainer.innerHTML = badgesList.map(b => {
                    const dt = b.earned_date ? F.formatDateIndo(String(b.earned_date).slice(0, 10)) : "";
                    return `
                    <div class="badge-item badge-card">
                        <div class="badge-top">
                            <span class="badge-title">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/></svg>
                                <span>${F.escapeHtml(b.badge_name || "Achievement")}</span>
                            </span>
                            <span class="badge-pts">+${F.escapeHtml(b.badge_points || 1)} pt</span>
                        </div>
                        <div class="badge-date">Diraih: ${F.escapeHtml(dt)}</div>
                    </div>
                    `;
                }).join("");
            }
        }
    }

    function recalculateRacePace(distKm, paceSec) {
        const finishTimeSec = Math.round(distKm * paceSec);
        const finishEl = document.getElementById("calcFinishTime");
        if (finishEl) finishEl.textContent = F.formatRaceTime(finishTimeSec);

        const paceEl = document.getElementById("calcPacePerKm");
        if (paceEl) paceEl.textContent = F.formatPacePerKm(paceSec);

        const hrProfile = (S.dashboardData && S.dashboardData.hr_zones_profile) ? S.dashboardData.hr_zones_profile : null;
        const zoneInfo = E.computeRacePaceZone(paceSec, hrProfile);

        const hrZoneEl = document.getElementById("calcHRZone");
        if (hrZoneEl) hrZoneEl.textContent = `${zoneInfo.zoneLabel} (${zoneInfo.hrRange})`;

        const hrSubEl = document.getElementById("calcHRTargetSub");
        if (hrSubEl) hrSubEl.textContent = `Target detak jantung: ${zoneInfo.hrRange} • Sumber: ${zoneInfo.source}`;

        const tableBody = document.getElementById("raceSplitsBody");
        if (!tableBody) return;

        const standardCheckpoints = [
            { name: "1K", d: 1.0 },
            { name: "5K", d: 5.0 },
            { name: "10K", d: 10.0 },
            { name: "Half (21.1K)", d: 21.0975 }
        ];
        const validCheckpoints = standardCheckpoints.filter(c => c.d < distKm - 0.05);
        let prevD = 0;
        let rowsHtml = "";

        validCheckpoints.forEach(cp => {
            const segDist = cp.d - prevD;
            const segSec = Math.round(segDist * paceSec);
            const cumSec = Math.round(cp.d * paceSec);
            prevD = cp.d;
            rowsHtml += `
            <tr>
                <td><strong>${F.escapeHtml(cp.name)}</strong></td>
                <td>${F.escapeHtml(F.fmtDecimal(cp.d, 2))} km</td>
                <td>${F.escapeHtml(F.formatRaceTime(segSec))}</td>
                <td><strong>${F.escapeHtml(F.formatRaceTime(cumSec))}</strong></td>
            </tr>
            `;
        });

        const finalSegDist = distKm - prevD;
        const finalSegSec = Math.round(finalSegDist * paceSec);
        const finishLabel = distKm >= 20 ? `${F.fmtDecimal(distKm, 1)}K` : `${Math.round(distKm)}K`;

        rowsHtml += `
        <tr class="finish-split-row">
            <td><strong>Finish (${F.escapeHtml(finishLabel)})</strong></td>
            <td>${F.escapeHtml(F.fmtDecimal(distKm, 2))} km</td>
            <td>${F.escapeHtml(F.formatRaceTime(finalSegSec))}</td>
            <td><strong>${F.escapeHtml(F.formatRaceTime(finishTimeSec))}</strong></td>
        </tr>
        `;
        tableBody.innerHTML = rowsHtml;
    }

    function syncRacePaceCalculatorToPill(pill) {
        const slider = document.getElementById("racePaceSlider");
        const dist = pill ? (parseFloat(pill.dataset && pill.dataset.distance) || 5.0) : 5.0;
        S.activeRaceDistance = dist;
        const predKey = (pill && pill.dataset && pill.dataset.predKey) ? pill.dataset.predKey : "predicted_time_5k_sec";

        let predSec = 0;
        if (S.dashboardData && S.dashboardData.performance_metrics && predKey && S.dashboardData.performance_metrics[predKey]) {
            predSec = Number(S.dashboardData.performance_metrics[predKey]);
        } else {
            const defaults = {
                predicted_time_5k_sec: 1671,
                predicted_time_10k_sec: 3623,
                predicted_time_half_marathon_sec: 8291,
                predicted_time_marathon_sec: 18686
            };
            predSec = defaults[predKey] || 1671;
        }

        // Clamp slider target pace to [210, 600]
        const rawPace = Math.round(predSec / S.activeRaceDistance);
        const targetPace = Math.max(210, Math.min(600, Number.isFinite(rawPace) ? rawPace : 334));
        if (slider) slider.value = targetPace;

        const noticeEl = document.getElementById("garminPredictionNotice");
        if (noticeEl) noticeEl.textContent = `Prediksi Garmin: ${F.formatPacePerKm(rawPace)}`;

        const subEl = document.getElementById("calcFinishSub");
        if (subEl) subEl.textContent = `Prediksi Resmi: ${F.formatRaceTime(predSec)}`;

        recalculateRacePace(S.activeRaceDistance, targetPace);
    }

    function initRacePaceCalculator() {
        const activePill = document.querySelector("#raceDistancePills .dist-pill.active");
        const slider = document.getElementById("racePaceSlider");
        if (!slider) return;
        if (!S.userCustomizedRacePace) {
            syncRacePaceCalculatorToPill(activePill);
            return;
        }
        const dist = activePill ? (parseFloat(activePill.dataset.distance) || 5.0) : 5.0;
        S.activeRaceDistance = dist;
        const paceSec = Math.max(210, Math.min(600, parseInt(slider.value, 10) || 334));
        recalculateRacePace(dist, paceSec);
    }

    // -------------------------------------------------------------------------
    // 5-Pillar WHOOP Renderers (Fully Bound to selectedCycleDate)
    // -------------------------------------------------------------------------
    function renderWhoopCycleBar(res) {
        const sel = document.getElementById("cycleDateSelect");
        const prevBtn = document.getElementById("cyclePrevDayBtn");
        const nextBtn = document.getElementById("cycleNextDayBtn");
        if (!sel || !res || !res.recovery || !Array.isArray(res.recovery.chronological)) return;
        const dates = res.recovery.chronological.map(r => r.calendar_date).filter(Boolean);
        if (dates.length === 0) return;

        const activeDate = S.resolveActiveCycleDate(res);
        const optionsHtml = [...dates].reverse().map(d =>
            `<option value="${F.escapeHtml(d)}"${d === activeDate ? " selected" : ""}>${F.escapeHtml(F.formatDateIndonesian(d))}</option>`
        ).join("");
        if (sel.innerHTML !== optionsHtml) sel.innerHTML = optionsHtml;
        sel.value = activeDate;

        const scopeEl = document.getElementById("cycleScopeIndicator");
        if (scopeEl) {
            const isLatest = activeDate === res.latestDate;
            scopeEl.textContent = isLatest
                ? `Tanggal siklus aktif: ${F.formatDateIndonesian(activeDate)} (Terbaru)`
                : `Tanggal siklus aktif: ${F.formatDateIndonesian(activeDate)} (Historis)`;
        }

        const idx = dates.indexOf(activeDate);
        if (prevBtn) prevBtn.disabled = idx <= 0;
        if (nextBtn) nextBtn.disabled = idx >= dates.length - 1;
    }

    function renderPhysiologyCommandDeck(res) {
        if (!res) return;
        const activeDate = S.resolveActiveCycleDate(res);

        // 1. Recovery Score Ring
        const rec = S.selectedCycleDate
            ? ((res.recovery && res.recovery.byDate && res.recovery.byDate[S.selectedCycleDate]) || null)
            : ((activeDate && res.recovery && res.recovery.byDate && res.recovery.byDate[activeDate]) || (res.recovery && res.recovery.latest) || null);
        const scoreVal = rec && rec.score !== null && rec.score !== undefined ? Math.round(Number(rec.score)) : null;

        const scoreEl = document.getElementById("cmdRecoveryScore");
        const arcEl = document.getElementById("cmdRecoveryRingArc");
        const badgeEl = document.getElementById("cmdRecoveryBadge");
        const pendingEl = document.getElementById("cmdSleepPendingBadge");
        const verdictEl = document.getElementById("cmdRecoveryVerdict");

        if (scoreEl) scoreEl.textContent = scoreVal !== null ? String(scoreVal) : "--";
        if (arcEl) {
            const circumference = 314.16;
            const pct = scoreVal !== null ? Math.max(0, Math.min(100, scoreVal)) / 100 : 0;
            arcEl.setAttribute("stroke-dashoffset", String(Number((circumference * (1 - pct)).toFixed(2))));
            const arcHex = (rec && rec.zone)
                ? (rec.zone.colorToken ? hexFromColorToken(rec.zone.colorToken) : (rec.zone.hex || hexFromColorToken("--accent-pine")))
                : hexFromColorToken("--accent-fjord");
            if (arcEl.style) arcEl.style.stroke = arcHex;
        }
        if (badgeEl) {
            if (scoreVal !== null && rec && rec.zone) {
                badgeEl.textContent = rec.zone.zone === "pine" ? "Optimal" : (rec.zone.zone === "ochre" ? "Moderat" : "Rendah");
                setPillTone(badgeEl, `tone-${rec.zone.zone || "fjord"}`);
            } else {
                badgeEl.textContent = "Kalibrasi";
                setPillTone(badgeEl, "tone-fjord");
            }
        }
        if (pendingEl) {
            const showPending = Boolean(rec && rec.sleepPendingSync);
            if (pendingEl.classList) pendingEl.classList.toggle("is-hidden", !showPending);
            if (pendingEl.style && pendingEl.style.display === "none") pendingEl.style.display = "";
        }
        if (verdictEl) {
            if (rec && rec.insufficientData && rec.insufficientReason) {
                verdictEl.textContent = rec.insufficientReason;
            } else {
                verdictEl.textContent = (rec && rec.zone && rec.zone.label) ? rec.zone.label : "Kalibrasi data pemulihan harian";
            }
        }

        const metaLineEl = document.getElementById("cmdRecoveryMetaLine");
        if (metaLineEl) {
            const methodLabel = (rec && rec.recoveryMode === "hybrid") ? "Hybrid Garmin" : "WHOOP Biometric";
            const availCnt = rec && Number.isFinite(rec.availableIndicatorsCount) ? rec.availableIndicatorsCount : 0;
            const totalCnt = rec && Number.isFinite(rec.totalIndicatorsCount) ? rec.totalIndicatorsCount : 4;
            const dateLabel = rec && rec.calendar_date ? F.formatDateIndonesian(rec.calendar_date) : F.formatDateIndonesian(activeDate);
            metaLineEl.textContent = `Estimasi Garmin Hub • Metode ${methodLabel} • ${availCnt}/${totalCnt} indikator tersedia • Baseline 28 hari (${dateLabel})`;
        }

        const comps = rec && rec.components ? rec.components : {};
        const hrvChip = document.getElementById("cmdContribHrv");
        const rhrChip = document.getElementById("cmdContribRhr");
        const sleepChip = document.getElementById("cmdContribSleep");
        const bbChip = document.getElementById("cmdContribBb");

        if (hrvChip) hrvChip.textContent = (comps.hrv && comps.hrv.available) ? `HRV ${Math.round(comps.hrv.value)} ms` : "HRV --";
        if (rhrChip) rhrChip.textContent = (comps.rhr && comps.rhr.available) ? `RHR ${Math.round(comps.rhr.value)} bpm` : "RHR --";
        if (sleepChip) {
            sleepChip.textContent = (comps.sleep && comps.sleep.available)
                ? (comps.sleep.pendingSync ? "Tidur: Menunggu Data Tidur" : `Tidur ${Math.round(comps.sleep.score)}%`)
                : "Tidur --";
        }
        if (bbChip) bbChip.textContent = (comps.bb && comps.bb.available) ? `Body Battery ${Math.round(comps.bb.value)}/100` : "Body Battery --";

        // 2. Day Strain & Optimal Target Band + AZM (bound to activeDate)
        const strainLatest = S.selectedCycleDate
            ? ((res.strainAzm && res.strainAzm.byDate && res.strainAzm.byDate[S.selectedCycleDate]) || null)
            : ((activeDate && res.strainAzm && res.strainAzm.byDate && res.strainAzm.byDate[activeDate]) || (res.strainAzm && res.strainAzm.latest) || null);
        const dayStrain = strainLatest && strainLatest.dayStrain !== null && strainLatest.dayStrain !== undefined
            ? Number(strainLatest.dayStrain)
            : 0;
        const insufficientRecovery = !rec || Boolean(rec.insufficientData) || scoreVal === null;
        const optRange = (strainLatest && strainLatest.optimalRange)
            ? strainLatest.optimalRange
            : E.computeOptimalStrainRange(scoreVal, dayStrain);

        const strainValEl = document.getElementById("cmdDayStrain");
        if (strainValEl) strainValEl.textContent = F.fmtDecimal(dayStrain, 1);

        const strainBadgeEl = document.getElementById("cmdStrainStatusBadge");
        if (strainBadgeEl) {
            if (insufficientRecovery) {
                strainBadgeEl.textContent = "Kalibrasi";
                setPillTone(strainBadgeEl, "tone-fjord");
            } else {
                strainBadgeEl.textContent = optRange.statusLabel || "Target Harian";
                setPillTone(strainBadgeEl, toneClassFromToken(optRange.colorToken));
            }
        }

        const optTextEl = document.getElementById("cmdOptimalStrainText");
        if (optTextEl) {
            optTextEl.textContent = insufficientRecovery
                ? "Optimal: --"
                : `Optimal: ${F.fmtDecimal(optRange.min, 1)}–${F.fmtDecimal(optRange.max, 1)}`;
        }

        const bandEl = document.getElementById("cmdOptimalStrainBand");
        if (bandEl) {
            if (bandEl.classList) bandEl.classList.toggle("is-hidden", insufficientRecovery);
            if (!insufficientRecovery && bandEl.style) {
                const leftPct = Math.max(0, Math.min(100, (optRange.min / 21.0) * 100));
                const widthPct = Math.max(2, Math.min(100 - leftPct, ((optRange.max - optRange.min) / 21.0) * 100));
                bandEl.style.left = `${leftPct.toFixed(1)}%`;
                bandEl.style.width = `${widthPct.toFixed(1)}%`;
            }
        }
        const fillEl = document.getElementById("cmdStrainFill");
        const markerEl = document.getElementById("cmdStrainMarker");
        const strainPct = Math.max(0, Math.min(100, (dayStrain / 21.0) * 100));
        if (fillEl && fillEl.style) fillEl.style.width = `${strainPct.toFixed(1)}%`;
        if (markerEl && markerEl.style) markerEl.style.left = `${strainPct.toFixed(1)}%`;

        const coachHintEl = document.getElementById("cmdStrainCoachHint");
        if (coachHintEl && E.computeStrainWorkoutCoach) {
            const coach = E.computeStrainWorkoutCoach(
                dayStrain,
                optRange,
                strainLatest ? strainLatest.rawLoad : null,
                {
                    insufficientRecovery,
                    missingIndicators: rec && Array.isArray(rec.missingIndicators) ? rec.missingIndicators : []
                }
            );
            coachHintEl.textContent = `${coach.headline}: ${coach.guidance}`;
        }

        const azmTodayEl = document.getElementById("cmdAzmToday");
        const azmWeekEl = document.getElementById("cmdAzmWeek");
        const azmRollEl = document.getElementById("cmdAzmRolling7");
        const weeklyAzm = res.strainAzm && res.strainAzm.weeklyAzm ? res.strainAzm.weeklyAzm : null;

        if (azmTodayEl) azmTodayEl.textContent = `${S.selectedCycleDate ? "Siklus" : "Hari Ini"}: ${strainLatest ? strainLatest.azmDay : 0} AZM`;
        if (azmWeekEl) azmWeekEl.textContent = weeklyAzm ? `Minggu Ini: ${weeklyAzm.currentWeekAzm} / 150 AZM` : "Minggu Ini: 0 / 150 AZM";
        if (azmRollEl) azmRollEl.textContent = weeklyAzm ? `7H Terakhir: ${weeklyAzm.rolling7Azm} AZM` : "7H Terakhir: 0 AZM";

        // 3. Sleep Coaching Summary (follows activeDate)
        const sleepLatest = S.selectedCycleDate
            ? ((res.sleepCoaching && res.sleepCoaching.byDate && res.sleepCoaching.byDate[S.selectedCycleDate]) || null)
            : ((activeDate && res.sleepCoaching && res.sleepCoaching.byDate && res.sleepCoaching.byDate[activeDate]) || (res.sleepCoaching && res.sleepCoaching.latest) || null);
        const sleepPerfEl = document.getElementById("cmdSleepPerfVal");
        const sleepBadgeEl = document.getElementById("cmdSleepPerfBadge");
        const tonightEl = document.getElementById("cmdSleepNeededTonight");
        const debtEl = document.getElementById("cmdSleepDebt");
        const consEl = document.getElementById("cmdSleepConsistency");
        const consSubEl = document.getElementById("cmdSleepConsistencySub");

        const perfPct = sleepLatest && sleepLatest.sleepPerfPct !== null && sleepLatest.sleepPerfPct !== undefined
            ? Math.round(sleepLatest.sleepPerfPct)
            : null;
        if (sleepPerfEl) sleepPerfEl.textContent = perfPct !== null ? String(perfPct) : "--";
        if (sleepBadgeEl) {
            const cat = sleepLatest && sleepLatest.sleepPerfCategory
                ? sleepLatest.sleepPerfCategory
                : E.getSleepPerfCategory(perfPct);
            sleepBadgeEl.textContent = cat.label || "--";
            setPillTone(sleepBadgeEl, toneClassFromToken(cat.colorToken));
        }
        const tonightMin = sleepLatest ? sleepLatest.sleepNeededTonightMin : (res.sleepCoaching ? res.sleepCoaching.tonightNeededMin : 450);
        if (tonightEl) tonightEl.textContent = F.formatMinutesHM(tonightMin);
        if (debtEl) debtEl.textContent = sleepLatest ? F.formatMinutesHM(sleepLatest.sleepDebtMin) : "0m";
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

        // 4. Health Monitor Mini Card (strictly follows selectedCycleDate via byDate[activeDate])
        const hmActive = S.selectedCycleDate
            ? ((res.healthMonitor && res.healthMonitor.byDate && res.healthMonitor.byDate[S.selectedCycleDate]) || null)
            : ((activeDate && res.healthMonitor && res.healthMonitor.byDate && res.healthMonitor.byDate[activeDate]) || (res.healthMonitor && res.healthMonitor.latest) || null);
        const hmStatusEl = document.getElementById("cmdHealthStatusBadge");
        const hmSummaryEl = document.getElementById("cmdHealthSummaryText");
        const hmMiniEl = document.getElementById("cmdHealthMetricsMini");

        if (hmActive && hmActive.summary) {
            if (hmStatusEl) {
                hmStatusEl.textContent = hmActive.summary.statusLabel;
                setPillTone(hmStatusEl, toneClassFromToken(hmActive.summary.colorToken));
            }
            if (hmSummaryEl) {
                hmSummaryEl.textContent = hmActive.summary.availableCount === 0
                    ? "Mengumpulkan minimal 5 hari baseline per metrik untuk aktivasi alarm deviasi."
                    : `${hmActive.summary.okCount} dari ${hmActive.summary.availableCount} biometrik aktif berada dalam rentang normal pribadi.`;
            }
        } else {
            if (hmStatusEl) { hmStatusEl.textContent = "Kalibrasi"; setPillTone(hmStatusEl, "tone-fjord"); }
            if (hmSummaryEl) hmSummaryEl.textContent = "Belum ada data biometrik untuk tanggal siklus ini.";
        }
        if (hmMiniEl && hmActive && Array.isArray(hmActive.metricsList)) {
            hmMiniEl.innerHTML = hmActive.metricsList.map(m => {
                const valStr = m.value !== null ? `${F.fmtDecimal(m.value, m.unit === "brpm" ? 1 : 0)}${m.unit === "%" ? "%" : ""}` : "--";
                const tone = toneClassFromToken(m.colorToken);
                const hasTone = m.status === "ok" || m.status === "warning" || m.status === "out_of_range";
                return `<span class="cmd-hm-chip ${hasTone ? tone : ""}">${F.escapeHtml(m.label)}: ${F.escapeHtml(valStr)}</span>`;
            }).join("");
        } else if (hmMiniEl) {
            hmMiniEl.innerHTML = `<span class="cmd-hm-chip">Data biometrik kosong</span>`;
        }
    }

    function renderSleepCoachingPanel(res) {
        if (!res || !res.sleepCoaching) return;
        const sc = res.sleepCoaching;
        const activeDate = S.resolveActiveCycleDate(res);
        const activeSleep = S.selectedCycleDate
            ? ((sc.byDate && sc.byDate[S.selectedCycleDate]) || null)
            : ((activeDate && sc.byDate && sc.byDate[activeDate]) || sc.latest || null);

        const tonightEl = document.getElementById("sleepCoachingTonightVal");
        const debtEl = document.getElementById("sleepCoachingDebtVal");
        const consLabelEl = document.getElementById("sleepCoachingConsistencyLabel");
        const consValEl = document.getElementById("sleepCoachingConsistencyVal");

        const tonightMin = activeSleep ? activeSleep.sleepNeededTonightMin : sc.tonightNeededMin;
        if (tonightEl) tonightEl.textContent = F.formatMinutesHM(tonightMin);
        if (debtEl) debtEl.textContent = activeSleep ? F.formatMinutesHM(activeSleep.sleepDebtMin) : "0m";
        if (consLabelEl) {
            consLabelEl.textContent = (activeSleep && activeSleep.consistencyMode === "duration_fallback")
                ? "Konsistensi Durasi"
                : "Konsistensi Jadwal";
        }
        if (consValEl) {
            consValEl.textContent = (activeSleep && activeSleep.sleepConsistencyPct !== null && activeSleep.sleepConsistencyPct !== undefined)
                ? `${Math.round(activeSleep.sleepConsistencyPct)}%`
                : "--";
        }

        const chrono = sc.chronological || [];
        let rows14 = chrono.slice(-14);
        if (S.selectedCycleDate) {
            const endIdx = chrono.findIndex(r => r && r.calendar_date === S.selectedCycleDate);
            if (endIdx >= 0) rows14 = chrono.slice(Math.max(0, endIdx - 13), endIdx + 1);
        }
        C.renderSleepDebtChart(rows14);
    }

    function renderWhoopSleepPlanner(res) {
        if (!res || !res.sleepCoaching || !E.computeSleepPlanner) return;
        const activeDate = S.resolveActiveCycleDate(res);
        const sleepRow = (activeDate && res.sleepCoaching.byDate && res.sleepCoaching.byDate[activeDate])
            ? res.sleepCoaching.byDate[activeDate]
            : res.sleepCoaching.latest;
        const plan = E.computeSleepPlanner(
            sleepRow,
            S.dashboardData ? S.dashboardData.daily_history : [],
            { mode: S.selectedSleepPlannerMode, wakeTimeStr: S.selectedSleepPlannerWakeTime }
        );
        const btEl = document.getElementById("sleepPlannerBedtimeVal");
        const metaEl = document.getElementById("sleepPlannerInBedMeta");
        if (btEl) btEl.textContent = `${plan.recommendedBedtimeFormatted} WIB`;
        if (metaEl) {
            metaEl.textContent = `${plan.goalLabel} • Tidur: ${F.formatMinutesHM(plan.goalSleepMin)} + buffer ${plan.avgAwakeBufferMin}m (total ${F.formatMinutesHM(plan.totalInBedMin)})`;
        }
    }

    function buildHealthMonitorSparklineSvg(values, strokeHex) {
        const valid = Array.isArray(values) ? values.map(v => Number(v)).filter(v => Number.isFinite(v)) : [];
        const w = 110, h = 30, pad = 4;
        if (valid.length < 2) {
            return `<svg class="hm-sparkline" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
                <line x1="${pad}" y1="${h / 2}" x2="${w - pad}" y2="${h / 2}" stroke="${F.escapeHtml(strokeHex)}" stroke-opacity="0.35" stroke-width="1.5" stroke-dasharray="3 3"/>
            </svg>`;
        }
        const minV = Math.min(...valid);
        const maxV = Math.max(...valid);
        const span = maxV - minV;
        const pts = valid.map((v, i) => ({
            x: C.svgCoord(pad + (i / (valid.length - 1)) * (w - pad * 2)),
            y: span === 0 ? C.svgCoord(h / 2) : C.svgCoord(pad + (h - pad * 2) - ((v - minV) / span) * (h - pad * 2))
        }));
        const last = pts[pts.length - 1];
        const poly = pts.map(p => `${p.x},${p.y}`).join(" ");
        return `<svg class="hm-sparkline" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
            <polyline points="${poly}" fill="none" stroke="${F.escapeHtml(strokeHex)}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="${last.x}" cy="${last.y}" r="2.4" fill="${F.escapeHtml(strokeHex)}"/>
        </svg>`;
    }

    function renderHealthMonitorSection(res) {
        const grid = document.getElementById("healthMonitorCardsGrid");
        const statusBadge = document.getElementById("healthMonitorStatusBadge");
        if (!grid || !res || !res.healthMonitor) return;

        const activeDate = S.resolveActiveCycleDate(res);
        const activeHm = S.selectedCycleDate
            ? ((res.healthMonitor.byDate && res.healthMonitor.byDate[S.selectedCycleDate]) || null)
            : ((activeDate && res.healthMonitor.byDate && res.healthMonitor.byDate[activeDate]) || res.healthMonitor.latest);

        if (!activeHm) {
            if (statusBadge) { statusBadge.textContent = "Baseline Sedang Dikalibrasi"; setPillTone(statusBadge, "tone-fjord"); }
            grid.innerHTML = `<div class="section-subtitle">Menunggu data telemetri harian untuk membangun baseline pribadi.</div>`;
            return;
        }

        if (statusBadge && activeHm.summary) {
            statusBadge.textContent = activeHm.summary.statusLabel;
            setPillTone(statusBadge, toneClassFromToken(activeHm.summary.colorToken));
        }

        grid.innerHTML = (activeHm.metricsList || []).map(m => {
            const toneCls = toneClassFromToken(m.colorToken);
            const strokeHex = hexFromColorToken(m.colorToken);
            const valText = m.value !== null && m.value !== undefined
                ? F.fmtDecimal(m.value, (m.unit === "brpm" || !Number.isInteger(Number(m.value))) ? 1 : 0)
                : "--";
            const sparkSvg = buildHealthMonitorSparklineSvg(m.recent14, strokeHex);

            let bandDotPct = 50;
            let bandText = "Baseline: --";
            let zText = `N=${m.historyCount}/28`;
            if (m.bandLow !== null && m.bandHigh !== null && m.zScore !== null) {
                bandDotPct = Math.max(4, Math.min(96, 50 + (Number(m.zScore) * 25)));
                bandText = `Normal: ${F.fmtDecimal(m.bandLow, 1)}–${F.fmtDecimal(m.bandHigh, 1)} ${m.unit}`;
                zText = `z=${m.zScore >= 0 ? "+" : ""}${F.fmtDecimal(m.zScore, 2)}`;
            } else if (m.status === "calibrating") {
                bandText = `Kalibrasi (${m.historyCount}/5 hari)`;
            } else {
                bandText = m.statusLabel;
            }

            return `
                <article class="hm-card">
                    <div class="hm-card-top">
                        <span class="hm-metric-name">${F.escapeHtml(m.label)}</span>
                        <span class="hm-status-badge ${F.escapeHtml(toneCls)}">${F.escapeHtml(m.statusLabel)}</span>
                    </div>
                    <div class="hm-val-spark-row">
                        <div class="hm-val-group">
                            <strong class="hm-val">${F.escapeHtml(valText)}</strong>
                            <span class="hm-unit">${F.escapeHtml(m.unit)}</span>
                        </div>
                        ${sparkSvg}
                    </div>
                    <div class="hm-baseline-band">
                        <div class="hm-band-track">
                            <div class="hm-band-normal"></div>
                            ${m.zScore !== null ? `<div class="hm-band-dot" style="left: ${bandDotPct.toFixed(1)}%;"></div>` : ""}
                        </div>
                        <div class="hm-band-meta">
                            <span>${F.escapeHtml(bandText)}</span>
                            <span>${F.escapeHtml(zText)}</span>
                        </div>
                    </div>
                </article>
            `;
        }).join("");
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
                optimalRange: row.optimalRange || E.computeOptimalStrainRange(rec ? rec.score : null, row.dayStrain),
                recoveryScore: rec ? rec.score : null
            };
        });
        const rows = S.currentRange > 0 ? combinedAll.slice(-S.currentRange) : combinedAll;
        const insights = res.insights || {};

        const acwrValEl = document.getElementById("acwrValue");
        const acwrBadgeEl = document.getElementById("acwrStatusBadge");
        const acwrMetaEl = document.getElementById("acwrMetaText");
        if (acwrValEl) {
            acwrValEl.textContent = insights.acwr !== null && insights.acwr !== undefined
                ? F.fmtDecimal(insights.acwr, 2)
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
                const chronicLabel = insights.isPartialChronic ? `Kronis Parsial (${insights.dayCount}H)` : "Kronis 28H";
                acwrMetaEl.textContent = `Akut 7H: ${F.fmtDecimal(insights.acuteMean, 2)} • ${chronicLabel}: ${F.fmtDecimal(insights.chronicMean, 2)}`;
            }
        }

        const rValEl = document.getElementById("strainRecoveryPearsonVal");
        const rDescEl = document.getElementById("strainRecoveryPearsonDesc");
        const rNum = Number(insights.pearsonR || 0);
        if (rValEl) rValEl.textContent = `r = ${rNum >= 0 ? "+" : ""}${F.fmtDecimal(rNum, 2)}`;
        if (rDescEl) {
            const pairCount = Array.isArray(insights.pairs) ? insights.pairs.length : 0;
            rDescEl.textContent = pairCount >= 3
                ? `Dihitung dari ${pairCount} pasangan hari berurutan`
                : "Menunggu minimal 3 pasangan hari berurutan";
        }

        // Stress Monitor respects selectedCycleDate if set
        const pick = S.getSelectedOrLatestDailyRow();
        const sm = S.selectedCycleDate
            ? E.computeStressMonitor(pick.row || {}, S.dashboardData ? S.dashboardData.daily_history : [])
            : (res.stressMonitor || null);
        const smDateEl = document.getElementById("stressMonitorDateLabel");
        const smRatioEl = document.getElementById("stressPassiveRatioBadge");
        const smBarEl = document.getElementById("stressMonitorStackedBar");
        const smLegendEl = document.getElementById("stressMonitorLegend");

        if (sm && smDateEl) {
            smDateEl.textContent = sm.calendar_date
                ? `${S.selectedCycleDate ? "Siklus" : "Hari terbaru"} (${F.formatDateIndo(sm.calendar_date)}) • Activity stress dipisahkan dari stres pasif`
                : "Memisahkan activity stress dari stres fisiologis pasif";
        }

        const pal = C.getThemePalette();
        if (sm && sm.mode === "segmented" && Array.isArray(sm.segments)) {
            if (smRatioEl) {
                smRatioEl.textContent = `Stres Pasif Tinggi: ${F.fmtDecimal(sm.passiveHighRatioPct, 1)}% (${sm.categoryLabel})`;
                setPillTone(smRatioEl, toneClassFromToken(sm.colorToken));
            }
            if (smBarEl) {
                smBarEl.innerHTML = sm.segments.map(seg => {
                    const segHex = seg.colorToken ? hexFromColorToken(seg.colorToken) : seg.hex;
                    return `<div class="stress-seg" style="width: ${Math.max(0, seg.pctTotal)}%; background: ${F.escapeHtml(segHex)};" title="${F.escapeHtml(seg.label)}: ${seg.minutes} mnt (${F.fmtDecimal(seg.pctTotal, 1)}%)"></div>`;
                }).join("");
            }
            if (smLegendEl) {
                smLegendEl.innerHTML = sm.segments.map(seg => {
                    const segHex = seg.colorToken ? hexFromColorToken(seg.colorToken) : seg.hex;
                    return `
                    <div class="stress-legend-item">
                        <span class="stress-legend-dot" style="background: ${F.escapeHtml(segHex)};"></span>
                        <span>${F.escapeHtml(seg.label)}: ${seg.minutes}m (${F.escapeHtml(F.fmtDecimal(seg.pctTotal, 1))}%)</span>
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
                smBarEl.innerHTML = `<div class="stress-seg" style="width: ${pct}%; background: ${F.escapeHtml(fillHex)};" title="Rata-rata Stres: ${avgS ?? "--"}"></div>`;
            }
            if (smLegendEl) {
                smLegendEl.innerHTML = `
                    <div class="stress-legend-item"><span class="stress-legend-dot" style="background: ${F.escapeHtml(pal.pine)};"></span><span>Rest (&lt;25)</span></div>
                    <div class="stress-legend-item"><span class="stress-legend-dot" style="background: ${F.escapeHtml(pal.ochre)};"></span><span>Moderat (25–50)</span></div>
                    <div class="stress-legend-item"><span class="stress-legend-dot" style="background: ${F.escapeHtml(pal.oxblood)};"></span><span>Tinggi (&gt;50)</span></div>
                    <div class="stress-legend-item"><span>Avg: ${avgS ?? "--"} • Max: ${maxS ?? "--"}</span></div>
                `;
            }
        }

        C.renderStrainRecoveryChart(rows, insights.pairs || []);
    }

    function isJournalFormActiveOrDirty() {
        if (S.journalFormDirty) return true;
        if (typeof document === "undefined") return false;
        const form = document.getElementById("journalCheckinForm");
        const active = document.activeElement;
        return Boolean(form && active && typeof form.contains === "function" && form.contains(active));
    }

    function syncJournalFormControlsFromEntry(dateStr, entry) {
        const dateInput = document.getElementById("journalDateInput");
        const customInput = document.getElementById("journalCustomTagInput");
        const noteInput = document.getElementById("journalNoteInput");
        const counterEl = document.getElementById("journalNoteCounter");
        const modeBadge = document.getElementById("journalFormModeBadge");

        if (dateInput && dateStr) dateInput.value = dateStr;

        S.selectedJournalEnergy = (entry && entry.energy_rating != null) ? Number(entry.energy_rating) : null;
        S.selectedJournalTags = new Set(entry && Array.isArray(entry.tags) ? entry.tags : []);

        document.querySelectorAll("#journalEnergyPills .energy-pill[data-energy]").forEach(btn => {
            const val = Number(btn.dataset ? btn.dataset.energy : 0);
            const isActive = S.selectedJournalEnergy === val;
            if (btn.classList) btn.classList.toggle("is-selected", isActive);
            if (typeof btn.setAttribute === "function") btn.setAttribute("aria-pressed", isActive ? "true" : "false");
        });

        document.querySelectorAll("#journalPresetTagsGrid .journal-tag-chip[data-tag]").forEach(btn => {
            const tagId = btn.dataset ? btn.dataset.tag : "";
            const isActive = Boolean(tagId && S.selectedJournalTags.has(tagId));
            if (btn.classList) btn.classList.toggle("is-selected", isActive);
            if (typeof btn.setAttribute === "function") btn.setAttribute("aria-pressed", isActive ? "true" : "false");
        });

        if (customInput) customInput.value = (entry && Array.isArray(entry.custom_tags)) ? entry.custom_tags.join(", ") : "";
        if (noteInput) noteInput.value = (entry && typeof entry.note === "string") ? entry.note : "";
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
        const store = E.readJournalStore();
        const entriesMap = store && store.entries ? store.entries : {};

        if (!isJournalFormActiveOrDirty()) {
            const dateInput = document.getElementById("journalDateInput");
            const defaultDate = (res && res.latestDate)
                || (S.dashboardData && S.dashboardData.daily_history && S.dashboardData.daily_history[0] && S.dashboardData.daily_history[0].calendar_date)
                || F.formatLocalDateYMD(new Date());
            if (dateInput) {
                const todayMax = F.formatLocalDateYMD(new Date());
                if (typeof dateInput.setAttribute === "function") {
                    dateInput.setAttribute("max", todayMax > defaultDate ? todayMax : defaultDate);
                }
            }
            const activeDate = (dateInput && dateInput.value && E.isValidDateKey(dateInput.value)) ? dateInput.value : defaultDate;
            syncJournalFormControlsFromEntry(activeDate, entriesMap[activeDate] || null);
        }

        const recentEl = document.getElementById("journalRecentList");
        if (recentEl) {
            const sortedDates = Object.keys(entriesMap).sort((a, b) => b.localeCompare(a)).slice(0, 7);
            if (sortedDates.length === 0) {
                recentEl.innerHTML = `<div class="section-subtitle">Belum ada entri jurnal tersimpan. Mulai check-in hari ini di form atas.</div>`;
            } else {
                const presetLabelMap = Object.create(null);
                E.JOURNAL_PRESET_TAGS.forEach(t => { presetLabelMap[t.id] = t.label; });

                recentEl.innerHTML = sortedDates.map(dt => {
                    const e = entriesMap[dt] || {};
                    const energyPill = e.energy_rating != null
                        ? `<span class="journal-entry-pill is-energy">Energi ${F.escapeHtml(e.energy_rating)}/5</span>`
                        : "";
                    const tagPills = [
                        ...(Array.isArray(e.tags) ? e.tags.map(t => (Object.prototype.hasOwnProperty.call(presetLabelMap, t) ? presetLabelMap[t] : t)) : []),
                        ...(Array.isArray(e.custom_tags) ? e.custom_tags : [])
                    ].map(lbl => `<span class="journal-entry-pill">${F.escapeHtml(lbl)}</span>`).join("");
                    const noteHtml = e.note ? `<p class="journal-entry-note">${F.escapeHtml(e.note)}</p>` : "";

                    return `
                        <article class="journal-entry-item">
                            <div class="journal-entry-top">
                                <span class="journal-entry-date">${F.escapeHtml(F.formatDateIndo(dt) || dt)}</span>
                                <div class="journal-entry-actions">
                                    <button type="button" class="journal-mini-btn" data-journal-edit="${F.escapeHtml(dt)}">Edit</button>
                                    <button type="button" class="journal-mini-btn is-danger" data-journal-delete="${F.escapeHtml(dt)}">Hapus</button>
                                </div>
                            </div>
                            <div class="journal-entry-tags">${energyPill}${tagPills}</div>
                            ${noteHtml}
                        </article>
                    `;
                }).join("");
            }
        }

        const recoveryByDate = (res && res.recovery && res.recovery.byDate) ? res.recovery.byDate : {};
        const dailyHistory = (S.dashboardData && Array.isArray(S.dashboardData.daily_history)) ? S.dashboardData.daily_history : [];
        const impactRes = E.computeJournalHabitImpacts(dailyHistory, recoveryByDate, store);

        const summaryEl = document.getElementById("journalImpactSummary");
        const listEl = document.getElementById("journalImpactBarsList");
        const isSleepMode = S.journalImpactMetric === "sleep";

        if (summaryEl) {
            const eligCnt = isSleepMode
                ? (impactRes.impacts || []).filter(x => x.eligibleSleep).length
                : impactRes.eligibleCount;
            summaryEl.textContent = `${impactRes.journaledDatesCount} hari berjurnal • ${eligCnt} kebiasaan lolos gate N ≥ 5`;
        }

        if (listEl) {
            const rawItems = [...(impactRes.impacts || [])];
            // Sort dynamically by active metric (deltaSleep vs deltaRecovery)
            rawItems.sort((a, b) => {
                const eligA = isSleepMode ? Boolean(a.eligibleSleep) : Boolean(a.eligible);
                const eligB = isSleepMode ? Boolean(b.eligibleSleep) : Boolean(b.eligible);
                if (eligA !== eligB) return eligA ? -1 : 1;
                if (eligA && eligB) {
                    const dA = isSleepMode ? (a.deltaSleep || 0) : (a.deltaRecovery || 0);
                    const dB = isSleepMode ? (b.deltaSleep || 0) : (b.deltaRecovery || 0);
                    return Math.abs(dB) - Math.abs(dA);
                }
                return (b.totalUses || 0) - (a.totalUses || 0);
            });

            if (rawItems.length === 0) {
                listEl.innerHTML = `<div class="section-subtitle">Belum ada tag kebiasaan yang tercatat di jurnal.</div>`;
            } else {
                listEl.innerHTML = rawItems.map(item => {
                    const eligible = isSleepMode ? item.eligibleSleep : item.eligible;
                    const deltaVal = isSleepMode ? item.deltaSleep : item.deltaRecovery;
                    const nW = isSleepMode ? item.nWithSleep : item.nWith;
                    const nWO = isSleepMode ? item.nWithoutSleep : item.nWithout;
                    const unitSuffix = isSleepMode ? " pt" : "%";

                    if (eligible && deltaVal !== null) {
                        const isPos = deltaVal >= 0;
                        const magPct = Math.min(100, Math.round((Math.abs(deltaVal) / 25) * 100));
                        const deltaStr = `${deltaVal >= 0 ? "+" : ""}${F.fmtDecimal(deltaVal, 1)}${unitSuffix}`;
                        return `
                            <div class="impact-row">
                                <div class="impact-row-header">
                                    <span class="impact-tag-name">${F.escapeHtml(item.label)}</span>
                                    <span class="impact-delta-badge ${isPos ? "tone-pine" : "tone-oxblood"}">${F.escapeHtml(deltaStr)}</span>
                                </div>
                                <div class="impact-diverging-track" aria-label="${F.escapeHtml(item.label)} ${F.escapeHtml(deltaStr)}">
                                    <div class="impact-half-left">${!isPos ? `<div class="impact-fill-neg" style="width: ${magPct}%;"></div>` : ""}</div>
                                    <div class="impact-center-axis"></div>
                                    <div class="impact-half-right">${isPos ? `<div class="impact-fill-pos" style="width: ${magPct}%;"></div>` : ""}</div>
                                </div>
                                <div class="impact-meta-line">Sampel: ${nW + nWO} hari (Dengan: ${nW}, Tanpa: ${nWO}) • Hubungan observasional, bukan sebab-akibat</div>
                            </div>
                        `;
                    }

                    const progressPct = Math.min(100, Math.round(((Math.min(5, nW) + Math.min(5, nWO)) / 10) * 100));
                    return `
                        <div class="impact-row">
                            <div class="impact-row-header">
                                <span class="impact-tag-name">${F.escapeHtml(item.label)}</span>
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

    function renderWhoopPerformanceAssessment(res) {
        if (!res || !E.computePerformanceAssessment) return;
        const pa = E.computePerformanceAssessment(
            res,
            S.dashboardData ? S.dashboardData.daily_history : [],
            S.dashboardData ? S.dashboardData.performance_metrics : null,
            S.selectedPaWindow
        );
        const avgRecEl = document.getElementById("paAvgRecovery");
        const avgStrEl = document.getElementById("paAvgStrain");
        const paceEl = document.getElementById("paPaceBadge");
        if (avgRecEl) avgRecEl.textContent = pa.avgRecovery !== null ? `${F.fmtDecimal(pa.avgRecovery, 1)}%` : "--%";
        if (avgStrEl) avgStrEl.textContent = pa.avgStrain !== null ? F.fmtDecimal(pa.avgStrain, 1) : "--";
        if (paceEl) {
            paceEl.textContent = pa.paceLabel;
            setPillTone(paceEl, toneClassFromToken(pa.paceTone));
        }

        const safePct = (v) => Math.max(0, Math.min(100, Number(v) || 0));
        const recBar = document.getElementById("paRecoveryBar");
        const recLeg = document.getElementById("paRecoveryLegend");
        if (recBar) {
            recBar.innerHTML = [
                `<div class="pa-seg pine" style="width:${safePct(pa.recoveryDist.pine.pct)}%"></div>`,
                `<div class="pa-seg ochre" style="width:${safePct(pa.recoveryDist.ochre.pct)}%"></div>`,
                `<div class="pa-seg oxblood" style="width:${safePct(pa.recoveryDist.oxblood.pct)}%"></div>`
            ].join("");
        }
        if (recLeg) {
            recLeg.innerHTML = [
                `<span class="pa-legend-item"><i class="pa-dot pine"></i>Prime ${F.escapeHtml(String(pa.recoveryDist.pine.pct))}%</span>`,
                `<span class="pa-legend-item"><i class="pa-dot ochre"></i>Mod ${F.escapeHtml(String(pa.recoveryDist.ochre.pct))}%</span>`,
                `<span class="pa-legend-item"><i class="pa-dot oxblood"></i>Low ${F.escapeHtml(String(pa.recoveryDist.oxblood.pct))}%</span>`
            ].join("");
        }

        const strBar = document.getElementById("paStrainBar");
        const strLeg = document.getElementById("paStrainLegend");
        if (strBar) {
            strBar.innerHTML = [
                `<div class="pa-seg fjord" style="width:${safePct(pa.strainDist.restorative.pct)}%"></div>`,
                `<div class="pa-seg pine" style="width:${safePct(pa.strainDist.moderate.pct)}%"></div>`,
                `<div class="pa-seg terracotta" style="width:${safePct(pa.strainDist.high.pct)}%"></div>`,
                `<div class="pa-seg oxblood" style="width:${safePct(pa.strainDist.all_out.pct)}%"></div>`
            ].join("");
        }
        if (strLeg) {
            strLeg.innerHTML = [
                `<span class="pa-legend-item"><i class="pa-dot fjord"></i>Light ${F.escapeHtml(String(pa.strainDist.restorative.pct))}%</span>`,
                `<span class="pa-legend-item"><i class="pa-dot pine"></i>Mod ${F.escapeHtml(String(pa.strainDist.moderate.pct))}%</span>`,
                `<span class="pa-legend-item"><i class="pa-dot terracotta"></i>High ${F.escapeHtml(String(pa.strainDist.high.pct))}%</span>`,
                `<span class="pa-legend-item"><i class="pa-dot oxblood"></i>AllOut ${F.escapeHtml(String(pa.strainDist.all_out.pct))}%</span>`
            ].join("");
        }

        const deltaGrid = document.getElementById("paDeltaGrid");
        if (deltaGrid) {
            const fmtD = (v, unit) => v === null ? "--" : `${v > 0 ? "+" : ""}${F.fmtDecimal(v, 1)} ${unit}`;
            deltaGrid.innerHTML = [
                `<div class="pa-delta-item"><span>HRV Delta</span><strong>${F.escapeHtml(fmtD(pa.hrvDelta, "ms"))}</strong></div>`,
                `<div class="pa-delta-item"><span>RHR Delta</span><strong>${F.escapeHtml(fmtD(pa.rhrDelta, "bpm"))}</strong></div>`,
                `<div class="pa-delta-item"><span>Sleep Perf</span><strong>${pa.avgSleepPerf !== null ? F.escapeHtml(F.fmtDecimal(pa.avgSleepPerf, 1) + "%") : "--"}</strong></div>`,
                `<div class="pa-delta-item"><span>Restorative</span><strong>${pa.avgRestorative !== null ? F.escapeHtml(F.fmtDecimal(pa.avgRestorative, 1) + "%") : "--"}</strong></div>`
            ].join("");
        }
    }

    function renderFivePillarsUI(precomputedResult = null) {
        if (!S.dashboardData) return;
        const res = precomputedResult || S.latestAnalyticsResult || E.analyzeAll(S.dashboardData, null, {
            rangeDays: S.currentRange,
            recoveryMode: S.selectedRecoveryModel
        });
        S.latestAnalyticsResult = res;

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

    function renderAllDashboardSections() {
        const data = S.dashboardData;
        if (!data) return;

        const prevMetricValues = S.hasAnimatedInitialMetrics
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

        renderHeaderMetadata();
        updateSyncStatusDisplay();

        // Compute GarminAnalyticsEngine.analyzeAll() ONCE per data/model/range update
        const res = E.analyzeAll(data, null, {
            rangeDays: S.currentRange,
            recoveryMode: S.selectedRecoveryModel
        });
        S.latestAnalyticsResult = res;

        const pick = S.getSelectedOrLatestDailyRow();
        renderKPIs(pick.row || {}, data.daily_history || []);
        renderChartsOverview(res);
        renderTelemetryHeatmap();
        renderActivities();
        renderComparePanel();
        renderAICoachIntelligence(res);
        renderPerformanceTab();
        renderFivePillarsUI(res);

        triggerMetricCountUpAnimations(data, prevMetricValues ? { startValues: prevMetricValues } : {});
        S.hasAnimatedInitialMetrics = true;

        if (S.activeKpiType) openKpiDrilldown(S.activeKpiType, false);
        recalculateWhatIfSimulator();
        initRacePaceCalculator();
        if (typeof AppEvents !== "undefined" && AppEvents.setupSpotlightAndTilt) {
            AppEvents.setupSpotlightAndTilt();
        }
    }

    return Object.freeze({
        KPI_CONFIGS,
        animateCountUp,
        triggerMetricCountUpAnimations,
        updateSyncStatusDisplay,
        showDataLoadNotice,
        showDashboardToast,
        renderKPISparklines,
        renderKPIs,
        renderChartsOverview,
        openKpiDrilldown,
        closeKpiDrilldown,
        updateKpiSimulator,
        updateSleepInspector,
        computeHeatmapLevel,
        selectHeatmapDate,
        renderTelemetryHeatmap,
        activityMatchesSearch,
        sortActivities,
        renderActivities,
        updateCompareToolbarStatus,
        renderComparePanel,
        toggleCompareActivity,
        renderModalHRZoneBar,
        openActivityModal,
        closeActivityModal,
        stepActivityModal,
        isActivityModalOpen,
        updateModalNavButtons,
        applyDiagnosticFilter,
        syncWeeklyBlueprintUI,
        renderAICoachIntelligence,
        recalculateWhatIfSimulator,
        renderSportDistribution,
        renderTrainingAnalytics,
        renderPerformanceTab,
        recalculateRacePace,
        syncRacePaceCalculatorToPill,
        initRacePaceCalculator,
        renderWhoopCycleBar,
        renderPhysiologyCommandDeck,
        renderSleepCoachingPanel,
        renderWhoopSleepPlanner,
        renderHealthMonitorSection,
        renderStrainRecoverySection,
        renderDailyJournalSection,
        syncJournalFormControlsFromEntry,
        renderPerformanceAzmPill,
        renderWhoopPerformanceAssessment,
        renderFivePillarsUI,
        renderAllDashboardSections
    });
})();

// =============================================================================
// 6. APP EVENTS (Live Polling, ARIA Tablist, Delegated Handlers & Keyboard Nav)
// =============================================================================
const AppEvents = (() => {
    const S = AppState;
    const C = AppCharts;
    const E = GarminAnalyticsEngine;
    const R = AppRenderers;

    let pollingDebounceTimer = null;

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
        const pal = C.getThemePalette();
        if (typeof Chart !== "undefined" && Chart.defaults) {
            Chart.defaults.color = pal.textSecondary;
            if ("borderColor" in Chart.defaults) Chart.defaults.borderColor = pal.gridColor;
        }
    }

    function switchToTab(tabId) {
        const tabButtons = document.querySelectorAll(".tab-btn");
        const tabContents = document.querySelectorAll(".tab-content");
        if (!tabButtons || !tabContents) return;

        S.activeTab = tabId;
        S.safeLSSet(S.STORAGE_KEYS.ACTIVE_TAB, tabId);

        tabButtons.forEach(b => {
            const isTarget = Boolean(b.dataset && b.dataset.tab === tabId);
            if (b.classList) b.classList.toggle("active", isTarget);
            if (typeof b.setAttribute === "function") {
                b.setAttribute("aria-selected", isTarget ? "true" : "false");
                b.setAttribute("tabindex", isTarget ? "0" : "-1");
            }
        });

        tabContents.forEach(c => {
            const isTarget = c.id === tabId;
            if (c.classList) c.classList.toggle("active", isTarget);
            c.hidden = !isTarget;
        });

        if (tabId === "tab-overview") {
            C.resizeChartsSafely([
                S.charts.stepsChart,
                S.charts.bodyBatteryChart,
                S.charts.sleepChart,
                S.charts.rhrChart,
                S.charts.recoveryCorrelationChart,
                S.charts.sleepArchitectureChart,
                S.charts.sleepDebtChart
            ]);
        } else if (tabId === "tab-insights") {
            C.resizeChartsSafely([S.charts.strainRecoveryChart]);
        } else if (tabId === "tab-performance") {
            C.resizeChartsSafely([S.charts.trainingLoadScatterChart]);
        }
    }

    function setupTabNavigation() {
        const tabList = document.getElementById("mainTabs");
        const tabButtons = Array.from(document.querySelectorAll(".tab-btn") || []);
        tabButtons.forEach(btn => {
            btn.addEventListener("click", () => {
                if (btn.dataset && btn.dataset.tab) switchToTab(btn.dataset.tab);
            });
        });

        if (tabList && typeof tabList.addEventListener === "function") {
            tabList.addEventListener("keydown", (e) => {
                if (!e) return;
                const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
                if (!keys.includes(e.key)) return;
                const btns = Array.from(tabList.querySelectorAll(".tab-btn") || []);
                if (btns.length === 0) return;
                const activeEl = typeof document !== "undefined" ? document.activeElement : null;
                const curIdx = Math.max(0, btns.indexOf(activeEl));
                let nextIdx = curIdx;
                if (e.key === "ArrowRight") nextIdx = (curIdx + 1) % btns.length;
                else if (e.key === "ArrowLeft") nextIdx = (curIdx - 1 + btns.length) % btns.length;
                else if (e.key === "Home") nextIdx = 0;
                else if (e.key === "End") nextIdx = btns.length - 1;

                if (typeof e.preventDefault === "function") e.preventDefault();
                const targetBtn = btns[nextIdx];
                if (targetBtn && targetBtn.dataset && targetBtn.dataset.tab) {
                    switchToTab(targetBtn.dataset.tab);
                    if (typeof targetBtn.focus === "function") targetBtn.focus();
                }
            });
        }
    }

    async function loadDashboardData(callback, forceRender = false, options = {}) {
        if (S.isFetchingData) {
            if (typeof callback === "function") callback();
            return;
        }
        S.isFetchingData = true;
        let loaded = false;
        const isPoll = Boolean(options && options.isPoll);
        const isFileProtocol = typeof window !== "undefined" && window.location && window.location.protocol === "file:";
        const prevGeneratedAt = S.dashboardData ? S.dashboardData.generated_at : null;

        try {
            const applyData = (data) => {
                if (data && typeof data === "object") {
                    const hasChanged = !S.dashboardData || prevGeneratedAt !== data.generated_at;
                    S.dashboardData = data;
                    if (hasChanged || forceRender) {
                        R.renderAllDashboardSections();
                    } else {
                        R.updateSyncStatusDisplay();
                    }
                    loaded = true;
                    return true;
                }
                return false;
            };

            const loadScriptOnce = (src) => new Promise((resolve) => {
                try {
                    if (typeof document === "undefined" || !document.head || typeof document.createElement !== "function") {
                        resolve(false);
                        return;
                    }
                    const oldScript = document.getElementById("dynamicDataScript");
                    if (oldScript && typeof oldScript.remove === "function") oldScript.remove();
                    const script = document.createElement("script");
                    script.id = "dynamicDataScript";
                    script.src = src;
                    script.onload = () => {
                        if (typeof window !== "undefined" && window.GARMIN_DASHBOARD_DATA && typeof window.GARMIN_DASHBOARD_DATA === "object") {
                            applyData(window.GARMIN_DASHBOARD_DATA);
                        }
                        resolve(loaded);
                    };
                    script.onerror = () => resolve(false);
                    document.head.appendChild(script);
                } catch (_) {
                    resolve(false);
                }
            });

            const shouldReinject = Boolean(forceRender || isPoll || !S.dashboardData);
            const cacheSuffix = (forceRender || isPoll || isFileProtocol) ? (`?t=${Date.now()}`) : "";

            if (!forceRender && !isPoll && typeof window !== "undefined" && window.GARMIN_DASHBOARD_DATA && typeof window.GARMIN_DASHBOARD_DATA === "object") {
                applyData(window.GARMIN_DASHBOARD_DATA);
            } else if (shouldReinject) {
                await loadScriptOnce("dashboard_data.js" + cacheSuffix);
            }

            if (!loaded) {
                await loadScriptOnce("../data/dashboard_data.js" + cacheSuffix);
            }

            // Never call fetch() on file://
            if (!loaded && !isFileProtocol && typeof fetch === "function") {
                try {
                    const response = await fetch("../data/dashboard_data.json" + cacheSuffix);
                    if (response && response.ok) {
                        const data = await response.json();
                        applyData(data);
                    }
                } catch (_) {}
            }

            if (!loaded) {
                R.showDataLoadNotice("Gagal memuat data. Jalankan run_sync.bat terlebih dahulu.");
            } else {
                R.updateSyncStatusDisplay();
            }
        } finally {
            S.isFetchingData = false;
            if (typeof callback === "function") callback();
        }
    }

    function scheduleBackgroundSync() {
        if (pollingDebounceTimer && typeof clearTimeout === "function") {
            clearTimeout(pollingDebounceTimer);
        }
        if (typeof setTimeout === "function") {
            pollingDebounceTimer = setTimeout(() => {
                pollingDebounceTimer = null;
                loadDashboardData(null, false, { isPoll: true });
            }, 500);
        } else {
            loadDashboardData(null, false, { isPoll: true });
        }
    }

    function setupActivityModal() {
        const activitiesGrid = document.getElementById("activitiesGrid");
        const modal = document.getElementById("activityModal");
        const closeBtn = document.getElementById("modalCloseBtn");

        if (activitiesGrid) {
            activitiesGrid.addEventListener("click", (e) => {
                if (!e || !e.target || typeof e.target.closest !== "function") return;
                const compareBtn = e.target.closest(".act-compare-btn");
                if (compareBtn) {
                    if (typeof e.stopPropagation === "function") e.stopPropagation();
                    if (typeof e.preventDefault === "function") e.preventDefault();
                    const actId = compareBtn.dataset ? compareBtn.dataset.activityId : compareBtn.getAttribute("data-activity-id");
                    if (actId) R.toggleCompareActivity(actId);
                    return;
                }
                const trigger = e.target.closest(".act-open-trigger");
                const card = (trigger && trigger.closest(".activity-item")) || e.target.closest(".activity-item");
                const actId = card ? (card.dataset ? card.dataset.activityId : card.getAttribute("data-activity-id")) : null;
                if (actId) R.openActivityModal(actId);
            });

            activitiesGrid.addEventListener("keydown", (e) => {
                if (!e || (e.key !== "Enter" && e.key !== " ")) return;
                if (!e.target || typeof e.target.closest !== "function") return;
                if (e.target.closest(".act-compare-btn")) return;
                const trigger = e.target.closest(".act-open-trigger");
                const card = (trigger && trigger.closest(".activity-item")) || e.target.closest(".activity-item");
                const actId = card ? (card.dataset ? card.dataset.activityId : card.getAttribute("data-activity-id")) : null;
                if (actId) {
                    if (typeof e.preventDefault === "function") e.preventDefault();
                    R.openActivityModal(actId);
                }
            });
        }

        if (closeBtn) closeBtn.addEventListener("click", () => R.closeActivityModal());

        const prevBtn = document.getElementById("modalPrevBtn");
        if (prevBtn) prevBtn.addEventListener("click", () => R.stepActivityModal(-1));

        const nextBtn = document.getElementById("modalNextBtn");
        if (nextBtn) nextBtn.addEventListener("click", () => R.stepActivityModal(1));

        if (modal) {
            modal.addEventListener("click", (e) => {
                if (e.target === modal) R.closeActivityModal();
            });
            modal.addEventListener("keydown", (e) => {
                if (e.key === "Tab") {
                    const rawFocusables = modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
                    const focusables = Array.from(rawFocusables || []).filter(el => !el.disabled);
                    if (focusables.length === 0) return;
                    const first = focusables[0];
                    const last = focusables[focusables.length - 1];
                    const isInsideModal = typeof modal.contains === "function"
                        ? modal.contains(document.activeElement)
                        : focusables.includes(document.activeElement);

                    if (!isInsideModal) {
                        e.preventDefault();
                        if (e.shiftKey) last.focus(); else first.focus();
                        return;
                    }
                    if (e.shiftKey) {
                        if (document.activeElement === first) { e.preventDefault(); last.focus(); }
                    } else if (document.activeElement === last) {
                        e.preventDefault();
                        first.focus();
                    }
                }
            });
        }

        if (typeof document !== "undefined" && typeof document.addEventListener === "function" && !document._modalEscBound) {
            document._modalEscBound = true;
            document.addEventListener("keydown", (e) => {
                if (!e) return;
                if (e.key === "Escape") {
                    if (R.isActivityModalOpen()) R.closeActivityModal();
                    else if (S.activeKpiType) R.closeKpiDrilldown();
                } else if (e.key === "ArrowLeft" && R.isActivityModalOpen()) {
                    R.stepActivityModal(-1);
                } else if (e.key === "ArrowRight" && R.isActivityModalOpen()) {
                    R.stepActivityModal(1);
                }
            });
        }
    }

    function setupRecoveryCorrelation() {
        const toggleContainer = document.getElementById("corrMetricToggle");
        if (!toggleContainer) return;
        const toggleButtons = toggleContainer.querySelectorAll(".toggle-pill");
        toggleButtons.forEach(btn => {
            btn.addEventListener("click", () => {
                toggleButtons.forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                S.correlationSleepMode = (btn.dataset && btn.dataset.metric) || "score";
                if (S.dashboardData && S.dashboardData.daily_history) {
                    const allDays = [...S.dashboardData.daily_history].reverse();
                    C.renderRecoveryCorrelationChart(allDays.slice(-S.currentRange));
                }
            });
        });
    }

    function setupActivityToolbar() {
        const searchInput = document.getElementById("activitySearchInput");
        const clearBtn = document.getElementById("activitySearchClearBtn");
        const sortSelect = document.getElementById("activitySortSelect");
        const clearCompareBtn = document.getElementById("activityClearCompareBtn");

        if (searchInput) {
            searchInput.addEventListener("input", (e) => {
                S.currentActivitySearch = (e && e.target && e.target.value ? e.target.value : "").trim();
                S.activitiesDisplayLimit = 30;
                if (clearBtn && clearBtn.classList) {
                    clearBtn.classList.toggle("is-hidden", !S.currentActivitySearch);
                    if (clearBtn.style && clearBtn.style.display === "none") clearBtn.style.display = "";
                }
                R.renderActivities();
            });
        }

        if (clearBtn) {
            clearBtn.addEventListener("click", () => {
                if (searchInput) searchInput.value = "";
                S.currentActivitySearch = "";
                S.activitiesDisplayLimit = 30;
                if (clearBtn.classList) clearBtn.classList.add("is-hidden");
                R.renderActivities();
                if (searchInput && typeof searchInput.focus === "function") searchInput.focus();
            });
        }

        if (sortSelect) {
            sortSelect.addEventListener("change", (e) => {
                S.currentActivitySort = e.target.value;
                S.activitiesDisplayLimit = 30;
                R.renderActivities();
            });
        }

        if (clearCompareBtn) {
            clearCompareBtn.addEventListener("click", () => {
                S.selectedCompareActivityIds = [];
                R.updateCompareToolbarStatus();
                R.renderComparePanel();
                R.renderActivities();
            });
        }
    }

    function setupKpiDrilldown() {
        const grid = document.querySelector(".kpi-grid");
        const bindRoot = grid || (typeof document !== "undefined" ? document : null);

        const toggleFromTarget = (target) => {
            if (!target || typeof target.closest !== "function") return false;
            const trigger = target.closest(".kpi-card-trigger[data-kpi-type]") || target.closest(".kpi-card[data-kpi-type]");
            if (!trigger) return false;
            const kpiType = trigger.dataset ? trigger.dataset.kpiType : trigger.getAttribute("data-kpi-type");
            if (!kpiType) return false;
            if (S.activeKpiType === kpiType) R.closeKpiDrilldown();
            else R.openKpiDrilldown(kpiType);
            return true;
        };

        if (bindRoot && typeof bindRoot.addEventListener === "function" && !bindRoot._kpiDelegatedBound) {
            bindRoot._kpiDelegatedBound = true;
            bindRoot.addEventListener("click", (e) => {
                if (e && e.target) toggleFromTarget(e.target);
            });
            bindRoot.addEventListener("keydown", (e) => {
                if (!e || (e.key !== "Enter" && e.key !== " ")) return;
                if (e.target && toggleFromTarget(e.target)) {
                    if (typeof e.preventDefault === "function") e.preventDefault();
                }
            });
        } else if (!grid && typeof document !== "undefined" && typeof document.querySelectorAll === "function") {
            // Fallback for minimal mock DOM without .kpi-grid or document.addEventListener bubbling
            document.querySelectorAll(".kpi-card[data-kpi-type], .kpi-card-trigger[data-kpi-type]").forEach(node => {
                if (node._kpiBound) return;
                node._kpiBound = true;
                node.addEventListener("click", () => toggleFromTarget(node));
                node.addEventListener("keydown", (e) => {
                    if (e && (e.key === "Enter" || e.key === " ")) {
                        if (typeof e.preventDefault === "function") e.preventDefault();
                        toggleFromTarget(node);
                    }
                });
            });
        }

        const closeBtn = document.getElementById("kpiDrilldownCloseBtn");
        if (closeBtn) closeBtn.addEventListener("click", () => R.closeKpiDrilldown());

        const slider = document.getElementById("kpiGoalSlider");
        if (slider) {
            slider.addEventListener("input", (e) => {
                if (S.activeKpiType) R.updateKpiSimulator(S.activeKpiType, e.target.value);
            });
        }
    }

    function setupWhatIfSimulator() {
        const sleepSlider = document.getElementById("simSleepHoursSlider");
        const stressSlider = document.getElementById("simStressSlider");
        if (sleepSlider) {
            sleepSlider.addEventListener("input", () => {
                const valEl = document.getElementById("simSleepHoursVal");
                if (valEl) valEl.textContent = `${AppFormatters.fmtDecimal(parseFloat(sleepSlider.value), 1)} Jam`;
                R.recalculateWhatIfSimulator();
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
                R.recalculateWhatIfSimulator();
            });
        }
        R.recalculateWhatIfSimulator();
    }

    function setupRacePredictionCrossLinks() {
        const raceCards = document.querySelectorAll("#tab-performance .race-card");
        if (!raceCards || raceCards.length === 0) return;
        const pillIdsByIndex = ["pill5K", "pill10K", "pillHM", "pillM"];
        const pillIdsByDist = { "5K": "pill5K", "10K": "pill10K", "21.1K": "pillHM", "42.2K": "pillM" };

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
                if (pill && typeof pill.click === "function") pill.click();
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

    function setupRacePaceCalculator() {
        const pills = document.querySelectorAll("#raceDistancePills .dist-pill");
        const slider = document.getElementById("racePaceSlider");
        pills.forEach(pill => {
            pill.addEventListener("click", () => {
                pills.forEach(p => p.classList.remove("active"));
                pill.classList.add("active");
                S.userCustomizedRacePace = false;
                R.syncRacePaceCalculatorToPill(pill);
            });
        });
        if (slider) {
            slider.addEventListener("input", (e) => {
                S.userCustomizedRacePace = true;
                const paceSec = Math.max(210, Math.min(600, parseInt(e.target.value, 10) || 334));
                R.recalculateRacePace(S.activeRaceDistance, paceSec);
            });
        }
        setupRacePredictionCrossLinks();
        R.initRacePaceCalculator();
    }

    function setupSpotlightAndTilt() {
        if (typeof document === "undefined" || typeof document.addEventListener !== "function") return;
        const cardSelector = ".kpi-card, .race-card, .pr-card, .insight-card, .compare-card";
        const isExplicitReduced = !document.documentElement ||
            (document.documentElement.getAttribute && document.documentElement.getAttribute("data-reduced-motion") === "true");
        const prefersReduced = isExplicitReduced &&
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const isTouchOnly = typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(hover: none), (pointer: coarse)").matches;

        if (document._spotlightDelegatedBound) return;
        document._spotlightDelegatedBound = true;

        let activeTiltedCard = null;
        const resetCard = (card) => {
            if (!card || !card.style) return;
            if (typeof card.style.removeProperty === "function") {
                card.style.removeProperty("--mouse-x");
                card.style.removeProperty("--mouse-y");
            }
            card.style.transform = "";
        };

        // Single delegated pointermove / pointerleave handler checking e.pointerType === "mouse"
        document.addEventListener("pointermove", (e) => {
            if (!e || isTouchOnly || e.pointerType !== "mouse") return;
            const card = e.target && typeof e.target.closest === "function" ? e.target.closest(cardSelector) : null;
            if (activeTiltedCard && activeTiltedCard !== card) {
                resetCard(activeTiltedCard);
                activeTiltedCard = null;
            }
            if (!card || typeof card.getBoundingClientRect !== "function") return;
            activeTiltedCard = card;
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            if (card.style && typeof card.style.setProperty === "function") {
                card.style.setProperty("--mouse-x", `${x}px`);
                card.style.setProperty("--mouse-y", `${y}px`);
            }
            const isDenseCard = card.classList && (card.classList.contains("insight-card") || card.classList.contains("compare-card"));
            if (!prefersReduced && !isDenseCard && rect.width > 0 && rect.height > 0 && card.style) {
                const px = (x - rect.width / 2) / (rect.width / 2);
                const py = (y - rect.height / 2) / (rect.height / 2);
                const maxTilt = 2;
                const rotX = (-(py * maxTilt)).toFixed(2);
                const rotY = (px * maxTilt).toFixed(2);
                card.style.transform = `perspective(1000px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale3d(1.006, 1.006, 1.006)`;
            }
        });

        document.addEventListener("pointerleave", () => {
            if (activeTiltedCard) {
                resetCard(activeTiltedCard);
                activeTiltedCard = null;
            }
        });
    }

    function setupBodyBatteryModeToggle() {
        const toggle = document.getElementById("bbModeToggle");
        if (!toggle || typeof toggle.querySelectorAll !== "function") return;
        const pills = toggle.querySelectorAll(".toggle-pill");
        pills.forEach(pill => {
            pill.addEventListener("click", () => {
                pills.forEach(p => p.classList && p.classList.remove("active"));
                if (pill.classList) pill.classList.add("active");
                S.bodyBatteryMode = (pill.dataset && pill.dataset.bbMode) || "peak";
                if (S.dashboardData && S.dashboardData.daily_history) {
                    const allDays = [...S.dashboardData.daily_history].reverse();
                    C.renderBodyBatteryChart(allDays.slice(-S.currentRange));
                }
            });
        });
    }

    function setupSleepArchitectureControls() {
        const select = document.getElementById("sleepNightSelect");
        if (!select) return;
        select.addEventListener("change", (e) => {
            const chosenDate = e && e.target ? e.target.value : "";
            if (!chosenDate) return;
            S.selectedSleepDate = chosenDate;
            const match = S.sleepArchHistoryCache.find(d => d.calendar_date === chosenDate);
            if (match) R.updateSleepInspector(match);
        });
    }

    function setupTelemetryHeatmapControls() {
        const modeToggle = document.getElementById("heatmapModeToggle");
        if (modeToggle && typeof modeToggle.querySelectorAll === "function") {
            const pills = modeToggle.querySelectorAll(".toggle-pill");
            pills.forEach(pill => {
                pill.addEventListener("click", () => {
                    pills.forEach(p => p.classList && p.classList.remove("active"));
                    if (pill.classList) pill.classList.add("active");
                    S.heatmapMode = (pill.dataset && pill.dataset.heatmapMode) || "steps";
                    R.renderTelemetryHeatmap();
                });
            });
        }
        const grid = document.getElementById("heatmapGrid");
        if (grid) {
            grid.addEventListener("click", (e) => {
                const cell = e && e.target && typeof e.target.closest === "function" ? e.target.closest(".heatmap-cell[data-date]") : null;
                if (cell && cell.dataset && cell.dataset.date) R.selectHeatmapDate(cell.dataset.date);
            });
            grid.addEventListener("keydown", (e) => {
                if (!e || (e.key !== "Enter" && e.key !== " ")) return;
                const cell = e.target && typeof e.target.closest === "function" ? e.target.closest(".heatmap-cell[data-date]") : null;
                if (cell && cell.dataset && cell.dataset.date) {
                    if (typeof e.preventDefault === "function") e.preventDefault();
                    R.selectHeatmapDate(cell.dataset.date);
                }
            });
        }
        const inspector = document.getElementById("heatmapDayInspector");
        if (inspector) {
            inspector.addEventListener("click", (e) => {
                const pill = e && e.target && typeof e.target.closest === "function" ? e.target.closest(".heatmap-workout-pill[data-activity-id]") : null;
                if (pill && pill.dataset && pill.dataset.activityId) R.openActivityModal(pill.dataset.activityId);
            });
        }
    }

    function setupDiagnosticFilters() {
        const pillsWrap = document.getElementById("diagnosticFilterPills");
        if (!pillsWrap || typeof pillsWrap.querySelectorAll !== "function") return;
        const pills = pillsWrap.querySelectorAll(".diag-filter-pill");
        pills.forEach(pill => {
            pill.addEventListener("click", () => {
                pills.forEach(p => p.classList && p.classList.remove("active"));
                if (pill.classList) pill.classList.add("active");
                S.diagnosticFilterMode = (pill.dataset && pill.dataset.diagFilter) || "all";
                R.applyDiagnosticFilter(S.diagnosticFilterMode);
            });
        });
    }

    function setupWeeklyBlueprintChecklist() {
        const buttons = document.querySelectorAll(".day-check-btn[data-day-check]");
        if (!buttons || buttons.length === 0) return;
        buttons.forEach(btn => {
            btn.addEventListener("click", () => {
                const idx = btn.dataset ? btn.dataset.dayCheck : null;
                if (!idx) return;
                const checks = S.readWeeklyChecks();
                checks[idx] = !checks[idx];
                S.writeWeeklyChecks(checks);
                R.syncWeeklyBlueprintUI();
            });
        });
        R.syncWeeklyBlueprintUI();
    }

    function setupExportSnapshot() {
        const triggerExport = (mode) => {
            if (!S.dashboardData) { R.showDashboardToast("Data telemetri belum dimuat."); return; }
            const payload = E.buildExportPayload(S.dashboardData, mode, S.selectedCycleDate);
            const filename = payload.suggested_filename || `garmin-telemetry-${mode}.json`;
            const scopeLabel = payload.scope_label || mode;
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
                    a.download = filename;
                    if (a.style) a.style.display = "none";
                    document.body.appendChild(a);
                    if (typeof a.click === "function") a.click();
                    if (typeof a.remove === "function") a.remove();
                    if (typeof URL.revokeObjectURL === "function" && typeof setTimeout === "function") {
                        setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
                    }
                }
                const menu = document.getElementById("headerActionsMenu");
                if (menu) menu.open = false;
                R.showDashboardToast(`Ekspor berhasil: ${scopeLabel}.`);
            } catch (_) {
                R.showDashboardToast("Gagal mengekspor data telemetri.");
            }
        };
        const bind = (id, mode) => {
            const el = document.getElementById(id);
            if (el) el.addEventListener("click", () => triggerExport(mode));
        };
        bind("exportSnapshotBtn", "latest");
        bind("exportSelectedDateBtn", "selected");
        bind("export30DaysBtn", "30d");
        bind("exportFullHistoryBtn", "all");
    }

    function setupGlobalKeyboardShortcuts() {
        if (typeof document === "undefined" || typeof document.addEventListener !== "function") return;
        document.addEventListener("keydown", (e) => {
            if (!e || e.ctrlKey || e.metaKey || e.altKey) return;
            const target = e.target;
            const tag = target && target.tagName ? String(target.tagName).toUpperCase() : "";
            if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
            if (R.isActivityModalOpen()) return;

            if (e.key === "1") switchToTab("tab-overview");
            else if (e.key === "2") switchToTab("tab-insights");
            else if (e.key === "3") switchToTab("tab-performance");
            else if (e.key === "/") {
                if (typeof e.preventDefault === "function") e.preventDefault();
                switchToTab("tab-overview");
                const searchInput = document.getElementById("activitySearchInput");
                if (searchInput && typeof searchInput.focus === "function") searchInput.focus();
            }
        });
    }

    function setupFivePillarControls() {
        const quickBtn = document.getElementById("quickJournalBtn");
        if (quickBtn) {
            quickBtn.addEventListener("click", () => {
                switchToTab("tab-insights");
                const journalSec = document.getElementById("dailyJournalSection") || document.getElementById("journalCheckinForm");
                if (journalSec && typeof journalSec.scrollIntoView === "function") {
                    const isExplicitReduced = typeof document !== "undefined" && document.documentElement &&
                        document.documentElement.getAttribute && document.documentElement.getAttribute("data-reduced-motion") === "true";
                    journalSec.scrollIntoView({ behavior: isExplicitReduced ? "auto" : "smooth", block: "start" });
                }
                const noteInput = document.getElementById("journalNoteInput");
                if (noteInput && typeof noteInput.focus === "function") noteInput.focus();
            });
        }

        const srToggle = document.getElementById("strainRecoveryModeToggle");
        if (srToggle && typeof srToggle.querySelectorAll === "function") {
            const pills = srToggle.querySelectorAll(".toggle-pill");
            pills.forEach(pill => {
                pill.addEventListener("click", () => {
                    pills.forEach(p => p.classList && p.classList.remove("active"));
                    if (pill.classList) pill.classList.add("active");
                    S.strainRecoveryMode = (pill.dataset && pill.dataset.srMode) || "trend";
                    if (S.latestAnalyticsResult) R.renderStrainRecoverySection(S.latestAnalyticsResult);
                });
            });
        }

        const impactToggle = document.getElementById("journalImpactMetricToggle");
        if (impactToggle && typeof impactToggle.querySelectorAll === "function") {
            const pills = impactToggle.querySelectorAll(".toggle-pill");
            pills.forEach(pill => {
                pill.addEventListener("click", () => {
                    pills.forEach(p => p.classList && p.classList.remove("active"));
                    if (pill.classList) pill.classList.add("active");
                    S.journalImpactMetric = (pill.dataset && pill.dataset.impactMetric) || "recovery";
                    R.renderDailyJournalSection(S.latestAnalyticsResult);
                });
            });
        }

        const form = document.getElementById("journalCheckinForm");
        const dateInput = document.getElementById("journalDateInput");
        const customInput = document.getElementById("journalCustomTagInput");
        const noteInput = document.getElementById("journalNoteInput");
        const counterEl = document.getElementById("journalNoteCounter");

        if (dateInput) {
            dateInput.addEventListener("change", () => {
                S.journalFormDirty = false;
                const store = E.readJournalStore();
                const dt = dateInput.value;
                R.syncJournalFormControlsFromEntry(dt, (store.entries && store.entries[dt]) || null);
            });
        }

        const energyWrap = document.getElementById("journalEnergyPills");
        if (energyWrap) {
            energyWrap.addEventListener("click", (e) => {
                const btn = e && e.target && typeof e.target.closest === "function" ? e.target.closest(".energy-pill[data-energy]") : null;
                if (!btn) return;
                const val = Number(btn.dataset ? btn.dataset.energy : 0);
                S.selectedJournalEnergy = (S.selectedJournalEnergy === val) ? null : val;
                S.journalFormDirty = true;
                energyWrap.querySelectorAll(".energy-pill[data-energy]").forEach(b => {
                    const active = Number(b.dataset ? b.dataset.energy : 0) === S.selectedJournalEnergy;
                    if (b.classList) b.classList.toggle("is-selected", active);
                    if (typeof b.setAttribute === "function") b.setAttribute("aria-pressed", active ? "true" : "false");
                });
            });
        }

        const tagsWrap = document.getElementById("journalPresetTagsGrid");
        if (tagsWrap) {
            tagsWrap.addEventListener("click", (e) => {
                const chip = e && e.target && typeof e.target.closest === "function" ? e.target.closest(".journal-tag-chip[data-tag]") : null;
                if (!chip || !chip.dataset || !chip.dataset.tag) return;
                const tagId = chip.dataset.tag;
                if (S.selectedJournalTags.has(tagId)) S.selectedJournalTags.delete(tagId);
                else S.selectedJournalTags.add(tagId);
                S.journalFormDirty = true;
                const active = S.selectedJournalTags.has(tagId);
                if (chip.classList) chip.classList.toggle("is-selected", active);
                if (typeof chip.setAttribute === "function") chip.setAttribute("aria-pressed", active ? "true" : "false");
            });
        }

        if (customInput) customInput.addEventListener("input", () => { S.journalFormDirty = true; });
        if (noteInput) {
            noteInput.addEventListener("input", () => {
                S.journalFormDirty = true;
                if (counterEl) counterEl.textContent = `${(noteInput.value || "").length} / 500`;
            });
        }

        if (form) {
            form.addEventListener("submit", (e) => {
                if (e && typeof e.preventDefault === "function") e.preventDefault();
                const dt = (dateInput && dateInput.value)
                    || (S.latestAnalyticsResult && S.latestAnalyticsResult.latestDate)
                    || AppFormatters.formatLocalDateYMD(new Date());
                const customTags = customInput && customInput.value
                    ? customInput.value.split(",").map(s => s.trim()).filter(Boolean)
                    : [];
                const noteVal = noteInput ? (noteInput.value || "") : "";

                const res = E.upsertJournalEntry(dt, {
                    tags: Array.from(S.selectedJournalTags),
                    custom_tags: customTags,
                    energy_rating: S.selectedJournalEnergy,
                    note: noteVal
                });
                if (!res.ok) {
                    R.showDashboardToast(res.error || "Gagal menyimpan entri jurnal.");
                    return;
                }
                S.journalFormDirty = false;
                if (S.dashboardData) {
                    S.latestAnalyticsResult = E.analyzeAll(S.dashboardData, res.store, {
                        rangeDays: S.currentRange,
                        recoveryMode: S.selectedRecoveryModel
                    });
                }
                R.syncJournalFormControlsFromEntry(dt, res.entry);
                R.renderDailyJournalSection(S.latestAnalyticsResult);
                if (res.persisted === false) {
                    R.showDashboardToast("Entri ditampilkan sementara, tetapi penyimpanan browser (localStorage) penuh atau diblokir.");
                } else {
                    R.showDashboardToast(`Jurnal ${AppFormatters.formatDateIndo(dt) || dt} berhasil disimpan.`);
                }
            });
        }

        const recentList = document.getElementById("journalRecentList");
        if (recentList) {
            recentList.addEventListener("click", (e) => {
                const editBtn = e && e.target && typeof e.target.closest === "function" ? e.target.closest("[data-journal-edit]") : null;
                if (editBtn && editBtn.dataset && editBtn.dataset.journalEdit) {
                    const dt = editBtn.dataset.journalEdit;
                    const store = E.readJournalStore();
                    S.journalFormDirty = false;
                    R.syncJournalFormControlsFromEntry(dt, (store.entries && store.entries[dt]) || null);
                    if (noteInput && typeof noteInput.focus === "function") noteInput.focus();
                    return;
                }
                const delBtn = e && e.target && typeof e.target.closest === "function" ? e.target.closest("[data-journal-delete]") : null;
                if (delBtn && delBtn.dataset && delBtn.dataset.journalDelete) {
                    const dt = delBtn.dataset.journalDelete;
                    const nextStore = E.deleteJournalEntry(dt);
                    S.journalFormDirty = false;
                    if (S.dashboardData) {
                        S.latestAnalyticsResult = E.analyzeAll(S.dashboardData, nextStore, {
                            rangeDays: S.currentRange,
                            recoveryMode: S.selectedRecoveryModel
                        });
                    }
                    const currentDt = dateInput ? dateInput.value : dt;
                    R.syncJournalFormControlsFromEntry(currentDt, (nextStore.entries && nextStore.entries[currentDt]) || null);
                    R.renderDailyJournalSection(S.latestAnalyticsResult);
                    R.showDashboardToast(`Entri jurnal ${AppFormatters.formatDateIndo(dt) || dt} dihapus.`);
                }
            });
        }

        const exportJournalBtn = document.getElementById("exportJournalBtn");
        if (exportJournalBtn) {
            exportJournalBtn.addEventListener("click", () => {
                const payload = E.exportJournalPayload();
                const dateTag = AppFormatters.formatLocalDateYMD(new Date());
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
                    R.showDashboardToast(`Jurnal (${Object.keys(payload.entries || {}).length} entri) berhasil diekspor.`);
                } catch (_) {
                    R.showDashboardToast("Gagal mengekspor jurnal JSON.");
                }
            });
        }

        const importJournalBtn = document.getElementById("importJournalBtn");
        const importFileInput = document.getElementById("importJournalFileInput");
        if (importJournalBtn && importFileInput) {
            importJournalBtn.addEventListener("click", () => {
                if (typeof importFileInput.click === "function") importFileInput.click();
            });
            importFileInput.addEventListener("change", () => {
                const file = importFileInput.files && importFileInput.files[0];
                if (!file || typeof FileReader === "undefined") return;
                const reader = new FileReader();
                reader.onload = () => {
                    const res = E.importJournalPayload(String(reader.result || ""), { mode: "merge" });
                    importFileInput.value = "";
                    if (!res.ok) { R.showDashboardToast(res.error || "File JSON jurnal tidak valid."); return; }
                    S.journalFormDirty = false;
                    if (S.dashboardData) {
                        S.latestAnalyticsResult = E.analyzeAll(S.dashboardData, res.store, {
                            rangeDays: S.currentRange,
                            recoveryMode: S.selectedRecoveryModel
                        });
                    }
                    const currentDt = dateInput ? dateInput.value : "";
                    if (currentDt && res.store && res.store.entries) {
                        R.syncJournalFormControlsFromEntry(currentDt, res.store.entries[currentDt] || null);
                    }
                    R.renderDailyJournalSection(S.latestAnalyticsResult);
                    if (res.persisted === false) {
                        R.showDashboardToast("Data jurnal diimpor sementara, tetapi penyimpanan browser (localStorage) penuh atau diblokir.");
                    } else {
                        R.showDashboardToast(`Berhasil mengimpor ${res.importedCount} entri jurnal (total ${res.totalCount}).`);
                    }
                };
                reader.readAsText(file, "utf-8");
            });
        }
    }

    function setupWhoopEditionControls() {
        S.hydratePersistedUiState();
        applyWhoopTheme(S.safeLSGet(S.STORAGE_KEYS.THEME, "sandstone"));

        const themeBtn = document.getElementById("themeToggleBtn");
        if (themeBtn) {
            themeBtn.addEventListener("click", () => {
                const cur = S.safeLSGet(S.STORAGE_KEYS.THEME, "sandstone");
                const next = cur === "whoop-dark" ? "sandstone" : "whoop-dark";
                S.safeLSSet(S.STORAGE_KEYS.THEME, next);
                applyWhoopTheme(next);
                if (S.dashboardData) {
                    R.renderChartsOverview(S.latestAnalyticsResult);
                    R.renderKPISparklines(S.dashboardData.daily_history || []);
                    R.renderTrainingAnalytics();
                    R.renderAICoachIntelligence(S.latestAnalyticsResult);
                    R.renderFivePillarsUI(S.latestAnalyticsResult);
                }
            });
        }

        const cycleSel = document.getElementById("cycleDateSelect");
        const prevBtn = document.getElementById("cyclePrevDayBtn");
        const nextBtn = document.getElementById("cycleNextDayBtn");
        const todayBtn = document.getElementById("cycleTodayBtn");

        const applyCycleDateChange = () => {
            if (S.dashboardData && Array.isArray(S.dashboardData.daily_history) && S.dashboardData.daily_history.length > 0) {
                const pick = S.getSelectedOrLatestDailyRow();
                R.renderKPIs(pick.row || S.dashboardData.daily_history[0], S.dashboardData.daily_history);
                R.triggerMetricCountUpAnimations(S.dashboardData);
            }
            R.renderAICoachIntelligence(S.latestAnalyticsResult);
            R.renderFivePillarsUI(S.latestAnalyticsResult);
        };
        const stepDate = (delta) => {
            if (!S.latestAnalyticsResult || !S.latestAnalyticsResult.recovery) return;
            const dates = S.latestAnalyticsResult.recovery.chronological.map(r => r.calendar_date).filter(Boolean);
            if (!dates.length) return;
            const cur = (S.selectedCycleDate && dates.includes(S.selectedCycleDate)) ? S.selectedCycleDate : dates[dates.length - 1];
            const nextIdx = Math.max(0, Math.min(dates.length - 1, dates.indexOf(cur) + delta));
            S.selectedCycleDate = dates[nextIdx];
            applyCycleDateChange();
        };
        if (cycleSel) cycleSel.addEventListener("change", (e) => { S.selectedCycleDate = e.target.value; applyCycleDateChange(); });
        if (prevBtn) prevBtn.addEventListener("click", () => stepDate(-1));
        if (nextBtn) nextBtn.addEventListener("click", () => stepDate(1));
        if (todayBtn) todayBtn.addEventListener("click", () => { S.selectedCycleDate = null; applyCycleDateChange(); });

        const qjBar = document.getElementById("quickJumpBar");
        if (qjBar) {
            qjBar.querySelectorAll("[data-jump-tab]").forEach(btn => {
                btn.addEventListener("click", () => {
                    const targetTab = btn.getAttribute("data-jump-tab");
                    const targetId = btn.getAttribute("data-jump-target");
                    if (targetTab) switchToTab(targetTab);
                    if (targetId) {
                        const targetEl = document.getElementById(targetId);
                        if (targetEl) {
                            if (typeof targetEl.scrollIntoView === "function") targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
                            if (targetId === "activitySearchInput" && typeof targetEl.focus === "function") targetEl.focus();
                        }
                    }
                });
            });
        }

        const modelWrap = document.getElementById("recoveryModelToggle");
        if (modelWrap) {
            const btns = modelWrap.querySelectorAll("[data-rec-model]");
            btns.forEach(b => {
                b.classList.toggle("active", b.getAttribute("data-rec-model") === S.selectedRecoveryModel);
                b.addEventListener("click", () => {
                    S.selectedRecoveryModel = b.getAttribute("data-rec-model") === "hybrid" ? "hybrid" : "whoop_pure";
                    S.safeLSSet(S.STORAGE_KEYS.RECOVERY_MODEL, S.selectedRecoveryModel);
                    btns.forEach(x => x.classList.toggle("active", x === b));
                    if (S.dashboardData) {
                        S.latestAnalyticsResult = E.analyzeAll(S.dashboardData, null, {
                            rangeDays: S.currentRange,
                            recoveryMode: S.selectedRecoveryModel
                        });
                        R.renderFivePillarsUI(S.latestAnalyticsResult);
                        R.renderAICoachIntelligence(S.latestAnalyticsResult);
                    }
                });
            });
        }

        const sleepWrap = document.getElementById("sleepPlannerModePills");
        if (sleepWrap) {
            const btns = sleepWrap.querySelectorAll("[data-sleep-mode]");
            btns.forEach(b => {
                b.classList.toggle("active", b.getAttribute("data-sleep-mode") === S.selectedSleepPlannerMode);
                b.addEventListener("click", () => {
                    S.selectedSleepPlannerMode = b.getAttribute("data-sleep-mode") || "peak";
                    S.safeLSSet(S.STORAGE_KEYS.SLEEP_MODE, S.selectedSleepPlannerMode);
                    btns.forEach(x => x.classList.toggle("active", x === b));
                    if (S.latestAnalyticsResult) R.renderWhoopSleepPlanner(S.latestAnalyticsResult);
                });
            });
        }
        const wakeInput = document.getElementById("sleepPlannerWakeInput");
        if (wakeInput) {
            wakeInput.value = S.selectedSleepPlannerWakeTime;
            wakeInput.addEventListener("change", (e) => {
                if (e.target.value) {
                    S.selectedSleepPlannerWakeTime = e.target.value;
                    S.safeLSSet(S.STORAGE_KEYS.SLEEP_WAKE, S.selectedSleepPlannerWakeTime);
                    if (S.latestAnalyticsResult) R.renderWhoopSleepPlanner(S.latestAnalyticsResult);
                }
            });
        }

        const paWrap = document.getElementById("paWindowToggle");
        if (paWrap) {
            const btns = paWrap.querySelectorAll("[data-pa-window]");
            btns.forEach(b => {
                b.classList.toggle("active", parseInt(b.getAttribute("data-pa-window"), 10) === S.selectedPaWindow);
                b.addEventListener("click", () => {
                    S.selectedPaWindow = parseInt(b.getAttribute("data-pa-window"), 10) === 30 ? 30 : 7;
                    S.safeLSSet(S.STORAGE_KEYS.PA_WINDOW, S.selectedPaWindow);
                    btns.forEach(x => x.classList.toggle("active", x === b));
                    if (S.latestAnalyticsResult) R.renderWhoopPerformanceAssessment(S.latestAnalyticsResult);
                });
            });
        }
    }

    function setupEventListeners() {
        const rangeButtons = document.querySelectorAll(".range-btn");
        rangeButtons.forEach(btn => {
            btn.classList.toggle("active", parseInt(btn.dataset.days, 10) === S.currentRange);
            btn.addEventListener("click", () => {
                rangeButtons.forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                S.currentRange = parseInt(btn.dataset.days, 10) || 30;
                S.safeLSSet(S.STORAGE_KEYS.CHART_RANGE, S.currentRange);
                if (S.dashboardData) {
                    S.latestAnalyticsResult = E.analyzeAll(S.dashboardData, null, {
                        rangeDays: S.currentRange,
                        recoveryMode: S.selectedRecoveryModel
                    });
                }
                R.renderChartsOverview(S.latestAnalyticsResult);
            });
        });

        const refreshBtn = document.getElementById("refreshBtn");
        if (refreshBtn) {
            refreshBtn.addEventListener("click", () => {
                if (refreshBtn.classList.contains("loading")) return;
                refreshBtn.classList.add("loading");
                loadDashboardData(() => {
                    refreshBtn.classList.remove("loading");
                }, true);
            });
        }

        const filterPills = document.querySelectorAll(".filter-pill");
        filterPills.forEach(pill => {
            pill.addEventListener("click", () => {
                filterPills.forEach(p => p.classList.remove("active"));
                pill.classList.add("active");
                S.currentActivityFilter = pill.dataset.type;
                S.activitiesDisplayLimit = 30;
                R.renderActivities();
            });
        });

        const loadMoreBtn = document.getElementById("loadMoreActivitiesBtn");
        if (loadMoreBtn) {
            loadMoreBtn.addEventListener("click", () => {
                S.activitiesDisplayLimit += 30;
                R.renderActivities();
            });
        }

        setupActivityModal();
        setupRecoveryCorrelation();
        setupActivityToolbar();
        setupBodyBatteryModeToggle();
        setupSleepArchitectureControls();
        setupTelemetryHeatmapControls();
        setupDiagnosticFilters();
        setupWeeklyBlueprintChecklist();
        setupExportSnapshot();
        setupGlobalKeyboardShortcuts();
        setupFivePillarControls();
        setupWhoopEditionControls();
        C.setupOfflineSvgInteractions();
    }

    function setupChartBreakpointResize() {
        if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
        let lastCompact = C.isCompactViewport();
        let lastNarrow = C.isVeryNarrowViewport();
        let resizeTimer = null;
        window.addEventListener("resize", () => {
            if (resizeTimer) clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                const nextCompact = C.isCompactViewport();
                const nextNarrow = C.isVeryNarrowViewport();
                if (nextCompact !== lastCompact || nextNarrow !== lastNarrow) {
                    lastCompact = nextCompact;
                    lastNarrow = nextNarrow;
                    if (S.dashboardData) {
                        R.renderChartsOverview(S.latestAnalyticsResult);
                        C.renderTrainingLoadScatterChart(S.dashboardData.activities || []);
                    }
                }
            }, 160);
        });
    }

    function init() {
        S.hydratePersistedUiState();
        setupTabNavigation();
        setupEventListeners();
        setupKpiDrilldown();
        setupWhatIfSimulator();
        setupRacePaceCalculator();
        setupSpotlightAndTilt();
        setupChartBreakpointResize();
        if (S.activeTab && S.activeTab !== "tab-overview") {
            switchToTab(S.activeTab);
        }
        loadDashboardData();

        if (typeof setInterval === "function") {
            setInterval(() => {
                loadDashboardData(null, false, { isPoll: true });
            }, 15000);
        }
        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
            window.addEventListener("focus", scheduleBackgroundSync);
        }
        if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
            document.addEventListener("visibilitychange", () => {
                if (document.visibilityState === "visible") scheduleBackgroundSync();
            });
        }
    }

    return Object.freeze({
        applyWhoopTheme,
        switchToTab,
        setupTabNavigation,
        loadDashboardData,
        setupActivityModal,
        setupRecoveryCorrelation,
        setupActivityToolbar,
        setupKpiDrilldown,
        setupWhatIfSimulator,
        setupRacePaceCalculator,
        setupSpotlightAndTilt,
        setupEventListeners,
        setupChartBreakpointResize,
        init
    });
})();

if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("DOMContentLoaded", () => {
        AppEvents.init();
    });
}

// =============================================================================
// EXPORTS & PRESERVED TOP-LEVEL TEST SEAMS
// =============================================================================
var KPI_CONFIGS = AppRenderers.KPI_CONFIGS;

var buildSleepDebtOfflineSvg = AppCharts.buildSleepDebtOfflineSvg;
var formatDateIndonesian = AppFormatters.formatDateIndonesian;
var formatDateIndo = AppFormatters.formatDateIndo;
var formatRaceTime = AppFormatters.formatRaceTime;
var formatPacePerKm = AppFormatters.formatPacePerKm;
var escapeHtml = AppFormatters.escapeHtml;
var renderAllDashboardSections = AppRenderers.renderAllDashboardSections;
var switchToTab = AppEvents.switchToTab;
var openActivityModal = AppRenderers.openActivityModal;
var closeActivityModal = AppRenderers.closeActivityModal;
var updateModalNavButtons = AppRenderers.updateModalNavButtons;
var animateCountUp = AppRenderers.animateCountUp;
var triggerMetricCountUpAnimations = AppRenderers.triggerMetricCountUpAnimations;
var toggleCompareActivity = AppRenderers.toggleCompareActivity;
var loadDashboardData = AppEvents.loadDashboardData;
var setupActivityModal = AppEvents.setupActivityModal;
var setupActivityToolbar = AppEvents.setupActivityToolbar;
var renderActivities = AppRenderers.renderActivities;
var activityMatchesSearch = AppRenderers.activityMatchesSearch;
var sortActivities = AppRenderers.sortActivities;
var setupKpiDrilldown = AppEvents.setupKpiDrilldown;
var openKpiDrilldown = AppRenderers.openKpiDrilldown;
var closeKpiDrilldown = AppRenderers.closeKpiDrilldown;
var updateKpiSimulator = AppRenderers.updateKpiSimulator;
var setupWhatIfSimulator = AppEvents.setupWhatIfSimulator;
var recalculateWhatIfSimulator = AppRenderers.recalculateWhatIfSimulator;
var setupRacePaceCalculator = AppEvents.setupRacePaceCalculator;
var recalculateRacePace = AppRenderers.recalculateRacePace;
var setupRecoveryCorrelation = AppEvents.setupRecoveryCorrelation;
var renderRecoveryCorrelationChart = AppCharts.renderRecoveryCorrelationChart;
var updateRecoveryInsightCard = AppCharts.updateRecoveryInsightCard;
var calculatePearsonCorrelation = AppCharts.calculatePearsonCorrelation;
var setupSpotlightAndTilt = AppEvents.setupSpotlightAndTilt;
var readWeeklyChecks = AppState.readWeeklyChecks;
var writeWeeklyChecks = AppState.writeWeeklyChecks;
var applyDiagnosticFilter = AppRenderers.applyDiagnosticFilter;
var syncWeeklyBlueprintUI = AppRenderers.syncWeeklyBlueprintUI;
var renderKPIs = AppRenderers.renderKPIs;
var renderChartsOverview = AppRenderers.renderChartsOverview;
var renderTelemetryHeatmap = AppRenderers.renderTelemetryHeatmap;
var renderAICoachIntelligence = AppRenderers.renderAICoachIntelligence;
var renderPerformanceTab = AppRenderers.renderPerformanceTab;
var renderFivePillarsUI = AppRenderers.renderFivePillarsUI;

// Global property accessors (zero loose `let` variables; preserves legacy VM harnesses)
if (typeof globalThis !== "undefined") {
    [
        ["dashboardData", "dashboardData"],
        ["currentRange", "currentRange"],
        ["currentActivityFilter", "currentActivityFilter"],
        ["currentActivitySearch", "currentActivitySearch"],
        ["selectedCompareActivityIds", "selectedCompareActivityIds"]
    ].forEach(([prop, stateKey]) => {
        if (!Object.getOwnPropertyDescriptor(globalThis, prop)) {
            Object.defineProperty(globalThis, prop, {
                configurable: true,
                enumerable: true,
                get: () => AppState[stateKey],
                set: (v) => { AppState[stateKey] = v; }
            });
        }
    });
}

if (typeof window !== "undefined") {
    window.AppFormatters = AppFormatters;
    window.AppState = AppState;
    window.AppCharts = AppCharts;
    window.GarminAnalyticsEngine = GarminAnalyticsEngine;
    window.AppRenderers = AppRenderers;
    window.AppEvents = AppEvents;
    window.loadDashboardData = loadDashboardData;
    window.openActivityModal = openActivityModal;
    window.closeActivityModal = closeActivityModal;
    window.buildSleepDebtOfflineSvg = buildSleepDebtOfflineSvg;
}
if (typeof module !== "undefined" && module.exports) {
    module.exports = GarminAnalyticsEngine;
}
