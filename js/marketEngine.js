// Global safety guard to prevent duplicate variable errors across decoupled scripts
if (typeof PROXY === 'undefined') {
    window.PROXY = "https://script.google.com/macros/s/AKfycbzA28YtFZenD8vH4tTDU95C2Mowv4uOTeGuCU_ipkkk7YpMnt-zDuxQ-EHMkfXiqIMY/exec?url=";
}

const BACKUP_PROXY = "https://api.allorigins.win/get?url=";
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// --- EXACT THINKORSWIM HULL MOVING AVERAGE (HMA) ---
function computeWMA(series, length) {
    const out = new Array(series.length).fill(null);
    if (length < 1 || series.length < length) return out;
    const denom = (length * (length + 1)) / 2;

    for (let i = length - 1; i < series.length; i++) {
        let weightedSum = 0;
        let valid = true;
        for (let j = 0; j < length; j++) {
            const val = series[i - j];
            if (val === null || val === undefined || isNaN(val)) {
                valid = false;
                break;
            }
            weightedSum += val * (length - j);
        }
        if (valid) out[i] = weightedSum / denom;
    }
    return out;
}

function computeHMA(series, length = 10) {
    const halfLen = Math.max(1, Math.floor(length / 2));
    const sqrtLen = Math.max(1, Math.round(Math.sqrt(length)));

    const wmaHalf = computeWMA(series, halfLen);
    const wmaFull = computeWMA(series, length);

    const diffSeries = series.map((_, i) => {
        if (wmaHalf[i] === null || wmaFull[i] === null) return null;
        return 2 * wmaHalf[i] - wmaFull[i];
    });

    return computeWMA(diffSeries, sqrtLen);
}

/**
 * Evaluates Candle Midpoint (Open + Close)/2 + 10-Period HMA
 * Matches myMarketTiming.tosts (for macro) and Column_%Chg.tosts (for equities/indices)
 */
function calculateHMAMetrics(history, isMacroProxy = false) {
    const N = history.length;
    if (N < 15) {
        return {
            valid: false,
            midpoint: 0,
            close: 0,
            hma10: 0,
            isUp: false,
            priceAboveMA: false,
            maRising: false,
            rating: 0,
            trendAge: 0,
            score: 0,
            midSeries: [],
            hmaSeries: [],
            ratingSeries: []
        };
    }

    // Carry forward valid midpoint just like CompoundValue(1, if valid then raw_price else price[1], raw_price)
    const midSeries = [];
    let lastValidMid = null;
    for (let i = 0; i < N; i++) {
        const rawMid = (history[i].o + history[i].c) / 2;
        if (!isNaN(rawMid) && rawMid > 0) {
            lastValidMid = rawMid;
        }
        midSeries.push(lastValidMid);
    }

    const hmaSeries = computeHMA(midSeries, 10);

    // Build bar-by-bar 4-tier rating history
    const ratingSeries = midSeries.map((p, i) => {
        const ma = hmaSeries[i];
        const prevP = i > 0 ? midSeries[i - 1] : null;
        const prevMa = i > 0 ? hmaSeries[i - 1] : null;
        if (p === null || ma === null || prevP === null || prevMa === null) return 0;

        const isUp = p > prevP;
        const priceAboveMA = p > ma;
        const maRising = ma > prevMa;

        if (isMacroProxy) {
            // Exact myMarketTiming.tosts logic:
            // if isUp then (if price > ma then 2 else 1) else (if price > ma then -1 else -2)
            return isUp ? (priceAboveMA ? 2 : 1) : (priceAboveMA ? -1 : -2);
        } else {
            // Exact Column_%Chg.tosts logic:
            // if priceUp and priceAboveMA and maRising then 2
            // else if priceUp and priceAboveMA then 1
            // else if !priceUp and !priceAboveMA and !maRising then -2
            // else -1
            if (isUp && priceAboveMA && maRising) return 2;
            if (isUp && priceAboveMA) return 1;
            if (!isUp && !priceAboveMA && !maRising) return -2;
            return -1;
        }
    });

    const lastIdx = N - 1;
    const prevIdx = N - 2;
    const midpoint = midSeries[lastIdx];
    const prevMidpoint = midSeries[prevIdx];
    const hma10 = hmaSeries[lastIdx];
    const prevHma10 = hmaSeries[prevIdx];
    const currentRating = ratingSeries[lastIdx];

    // Consecutive bars in current rating state
    let trendAge = 0;
    for (let i = lastIdx; i >= 0; i--) {
        if (ratingSeries[i] === currentRating && currentRating !== 0) {
            trendAge++;
        } else {
            break;
        }
    }

    const distanceHMA = hma10 ? ((midpoint - hma10) / hma10) * 100 : 0;

    return {
        valid: midpoint !== null && hma10 !== null,
        midpoint: parseFloat((midpoint || 0).toFixed(2)),
        close: parseFloat(history[lastIdx].c.toFixed(2)),
        hma10: parseFloat((hma10 || 0).toFixed(2)),
        isUp: midpoint > prevMidpoint,
        priceAboveMA: midpoint > hma10,
        maRising: hma10 > prevHma10,
        rating: currentRating,
        trendAge: trendAge,
        score: parseFloat(distanceHMA.toFixed(2)),
        midSeries,
        hmaSeries,
        ratingSeries
    };
}

/**
 * Evaluates the exact 6-State Master Directive from myMarketTiming.tosts
 * Incorporates VIX, /VX (if live), and 10Y Yield (5.00% ceiling)
 */
function evaluateMasterDirective(vixEval, vxEval, tnxEval) {
    const yieldCeiling = 5.00;
    const hasVX = vxEval && vxEval.valid && vxEval.rating !== 0;

    const vLen = vixEval.ratingSeries.length;
    const tLen = tnxEval.ratingSeries.length;
    const xLen = hasVX ? vxEval.ratingSeries.length : vLen;
    const maxOffsets = Math.min(vLen, tLen, xLen);

    // Evaluate offset bars back from EACH symbol's own latest bar (0 = today, 1 = yesterday)
    const getStateAtOffset = (offset) => {
        const vIdx = vLen - 1 - offset;
        const tIdx = tLen - 1 - offset;
        const xIdx = xLen - 1 - offset;
        if (vIdx < 0 || tIdx < 0 || xIdx < 0) return 0;

        const r1 = vixEval.ratingSeries[vIdx] || 0;
        const r2 = hasVX ? (vxEval.ratingSeries[xIdx] || 0) : r1;
        const r3 = tnxEval.ratingSeries[tIdx] || 0;
        const p3 = tnxEval.midSeries[tIdx] || 0;

        if (r1 === 0 || r3 === 0) return 0;

        const yldAboveCeiling = p3 >= yieldCeiling;
        const volStrongDown = (r1 === -2) && (r2 === -2);
        const volSoftDown = (r1 < 0) && (r2 < 0) && !volStrongDown;
        const volAnyUp = (r1 > 0) || (r2 > 0);

        const isStrongBuy = volStrongDown && (r3 === -2);
        const isSoftBuy = (volStrongDown || volSoftDown) && (r3 < 0) && !isStrongBuy;
        const isUnwindBuy = (r1 < 0) && (r2 < 0) && (r3 > 0) && !yldAboveCeiling;
        const isRateWarn = (r1 < 0) && (r2 < 0) && (r3 > 0) && yldAboveCeiling;
        const isDualSell = volAnyUp && (r3 > 0) && yldAboveCeiling;

        if (isDualSell) return 6;
        if (volAnyUp) return 5;
        if (isRateWarn) return 4;
        if (isUnwindBuy) return 3;
        if (isSoftBuy) return 2;
        if (isStrongBuy) return 1;
        return 0;
    };

    const stateCode = maxOffsets > 0 ? getStateAtOffset(0) : 0;

    // Exact TOS dir_age: resets to 0 on state change, increments +1 each bar state holds
    let dirAge = 0;
    for (let offset = 0; offset < maxOffsets - 1; offset++) {
        if (getStateAtOffset(offset) === stateCode && getStateAtOffset(offset + 1) === stateCode) {
            dirAge++;
        } else {
            break;
        }
    }

    const stateMap = {
        1: { label: "CALM MARKET",           go: true,  tier: "GO" },
        2: { label: "SOFT BUY MARKET",       go: true,  tier: "GO" },
        3: { label: "BUY (10Y Bounce <5%)",  go: true,  tier: "GO" },
        4: { label: "MIXED / High 10Y",      go: false, tier: "CAUTION" },
        5: { label: "High VIX",              go: false, tier: "NO-GO" },
        6: { label: "High VIX & High 10Y",   go: false, tier: "NO-GO" },
        0: { label: "INITIALIZING",          go: false, tier: "NO-GO" }
    };

    return {
        stateCode,
        ...stateMap[stateCode],
        dirAge,
        hasVX: false,
        spread: null,
        spreadShrinking: false
    };
}

// --- MAIN DATA ENGINE ---
async function fetchMarketData(symbols) {
    let results = {
        indices: {},
        yield: 0,
        masterDirective: null,
        ts: new Date().toLocaleTimeString(),
        moneyFlow: []
    };

    let macroEvals = {};

    for (let sym of symbols) {
        try {
            await sleep(140);
            const targetUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${sym}?interval=1d&range=6mo`;
            let response, raw;

            try {
                response = await fetch(PROXY + encodeURIComponent(targetUrl), { method: 'GET', redirect: 'follow' });
                raw = await response.json();
            } catch (e) {
                console.warn(`Primary proxy error on ${sym}. Trying fallback...`);
                response = await fetch(BACKUP_PROXY + encodeURIComponent(targetUrl));
                const wrappedData = await response.json();
                raw = JSON.parse(wrappedData.contents);
            }

            if (raw?.chart?.result?.[0]) {
                const res = raw.chart.result[0];
                const ind = res.indicators.quote[0];
                const ticker = sym.replace('%5E', '').replace('=F', '').toUpperCase();

                // Auto-detect if Yahoo quotes ^TNX x10 (e.g., 42.50 -> 4.25%) or already in percent (4.25%)
                const firstValidClose = (ind.close || []).find(v => v !== null && v !== undefined) || 0;
                const scaleFactor = (ticker === "TNX" && firstValidClose > 20) ? 0.1 : 1.0;

                const history = (res.timestamp || []).map((t, i) => {
                    const closeVal = ind.close?.[i];
                    if (closeVal === null || closeVal === undefined) return null;
                    const c = closeVal * scaleFactor;
                    const o = (ind.open?.[i] !== null && ind.open?.[i] !== undefined) ? ind.open[i] * scaleFactor : c;
                    const h = (ind.high?.[i] !== null && ind.high?.[i] !== undefined) ? ind.high[i] * scaleFactor : c;
                    const l = (ind.low?.[i] !== null && ind.low?.[i] !== undefined) ? ind.low[i] * scaleFactor : c;
                    return { o, h, l, c };
                }).filter(d => d !== null);

                if (history.length < 2) continue;

                const isMacro = (ticker === "VIX" || ticker === "VX" || ticker === "TNX");
                const hmaEval = calculateHMAMetrics(history, isMacro);
                if (isMacro) macroEvals[ticker] = hmaEval;

                const last = history[history.length - 1];
                const prev = history[history.length - 2];
                const currentPrice = last.c;

                const last5Days = history.slice(-5);
                const weekHigh = Math.max(...last5Days.map(d => d.h));
                const weekLow = Math.min(...last5Days.map(d => d.l));

                let currentPct = 50;
                const weekRange = weekHigh - weekLow;
                if (weekRange > 0) currentPct = ((currentPrice - weekLow) / weekRange) * 100;
                currentPct = Math.max(0, Math.min(100, currentPct));

                const prevMid = (prev.o + prev.c) / 2;
                const midChangePct = prevMid > 0 ? (((hmaEval.midpoint - prevMid) / prevMid) * 100).toFixed(2) : "0.00";

                results.indices[ticker] = {
                    valid: hmaEval.valid,
                    price: currentPrice.toFixed(2),
                    midpoint: hmaEval.midpoint.toFixed(2),
                    hma10: hmaEval.hma10.toFixed(2),
                    midChangePct: parseFloat(midChangePct),
                    isUp: hmaEval.isUp,
                    priceAboveMA: hmaEval.priceAboveMA,
                    maRising: hmaEval.maRising,
                    rating: hmaEval.rating,
                    trendAge: hmaEval.trendAge,
                    score: hmaEval.score,
                    weekHigh: weekHigh.toFixed(2),
                    weekLow: weekLow.toFixed(2),
                    currentPct: currentPct.toFixed(1)
                };

                if (ticker === "TNX") results.yield = currentPrice;
            }
        } catch (e) {
            console.error(`Pipeline drop for symbol ${sym}:`, e);
        }
    }

    if (macroEvals["VIX"] && macroEvals["TNX"]) {
        results.masterDirective = evaluateMasterDirective(
            macroEvals["VIX"],
            macroEvals["VX"],
            macroEvals["TNX"]
        );
    }

    const sectorKeys = Object.keys(indexConfigs.sectors);
    results.moneyFlow = sectorKeys
        .filter(s => results.indices[s])
        .map(s => ({
            ticker: s,
            rating: results.indices[s].rating,
            score: results.indices[s].score
        }))
        .sort((a, b) => b.rating - a.rating || b.score - a.score);

    return results;
}