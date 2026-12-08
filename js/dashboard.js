function updateMarketSessionBanner() {
    const now = new Date();
    const localClock = document.getElementById('clock');
    if (localClock) localClock.innerText = now.toLocaleTimeString();

    const labelEl = document.getElementById('session-status-label');
    const etClockEl = document.getElementById('session-et-clock');
    const bannerEl = document.getElementById('session-alert-banner');
    if (!labelEl || !bannerEl) return;

    const etFormatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
    const parts = etFormatter.formatToParts(now);
    const weekday = parts.find(p => p.type === 'weekday').value;
    let hour = parseInt(parts.find(p => p.type === 'hour').value, 10);
    if (hour === 24) hour = 0;
    const minute = parseInt(parts.find(p => p.type === 'minute').value, 10);
    const second = parseInt(parts.find(p => p.type === 'second').value, 10);
    const etTimeFloat = hour + (minute / 60);

    if (etClockEl) {
        const pad = (n) => String(n).padStart(2, '0');
        etClockEl.innerText = `${weekday.toUpperCase()} ${pad(hour)}:${pad(minute)}:${pad(second)} ET`;
    }

    let title = "";
    let subtext = "";
    let color = "#888";
    let border = "#222";
    let bg = "#0c0c0c";

    const isSaturday = (weekday === 'Sat');
    const isSunday = (weekday === 'Sun');
    const isFriday = (weekday === 'Fri');

    if (isSaturday || (isSunday && etTimeFloat < 18.0) || (isFriday && etTimeFloat >= 17.0)) {
        title = "⛔ WEEKEND — MARKETS CLOSED";
        subtext = "Futures reopen Sunday 18:00 ET (15:00 PT)";
        color = "#888888";
        border = "#2a2a2a";
        bg = "#0a0a0a";
    } else if (!isSunday && etTimeFloat >= 17.0 && etTimeFloat < 18.0) {
        title = "🔧 MAINTENANCE HOUR (17:00 – 18:00 ET)";
        subtext = "CME / CBOE daily halt — quotes & futures paused until 18:00 ET";
        color = "#ff5f5f";
        border = "#ff5f5f";
        bg = "#1c0b0e";
    } else if (!isSunday && etTimeFloat >= 9.5 && etTimeFloat < 16.0) {
        title = "🟢 NORMAL DAY SESSION (09:30 – 16:00 ET)";
        subtext = "Cash equities & spot VIX live — full liquidity active";
        color = "#4ade80";
        border = "#4ade80";
        bg = "#091811";
    } else if (!isSunday && etTimeFloat >= 4.0 && etTimeFloat < 9.5) {
        title = "🟡 PRE-MARKET SESSION (04:00 – 09:30 ET)";
        subtext = "Extended pre-market equities & futures active — watch liquidity";
        color = "#fbbf24";
        border = "#fbbf24";
        bg = "#1f1908";
    } else if (!isSunday && etTimeFloat >= 16.0 && etTimeFloat < 17.0) {
        title = "🟠 POST-MARKET SESSION (16:00 – 17:00 ET)";
        subtext = "After-hours equities & late futures settlement before 17:00 ET halt";
        color = "#fb923c";
        border = "#fb923c";
        bg = "#1c1208";
    } else {
        title = "🌙 NIGHT / OVERNIGHT SESSION (18:00 – 04:00 ET)";
        subtext = "Globex / CBOE overnight futures only — spot VIX paused until 04:00 ET";
        color = "#38bdf8";
        border = "#38bdf8";
        bg = "#08141c";
    }

    labelEl.innerHTML = `<span style="color:${color};">${title}</span> <span style="color:#777; font-weight:normal; margin-left:8px;">— ${subtext}</span>`;
    bannerEl.style.borderColor = border;
    bannerEl.style.background = bg;
}
const updateClock = updateMarketSessionBanner;
updateMarketSessionBanner();
setInterval(updateMarketSessionBanner, 1000);

// VIEW TOGGLE LOGIC
function switchView(viewName) {
    const macroView = document.getElementById('macro-view');
    const valView = document.getElementById('val-view');
    const tabMacro = document.getElementById('tab-macro');
    const tabVal = document.getElementById('tab-val');

    if (!macroView || !valView) return;

    if (viewName === 'macro') {
        macroView.style.display = 'block';
        valView.style.display = 'none';
        if (tabMacro) tabMacro.classList.add('active');
        if (tabVal) tabVal.classList.remove('active');
    } else {
        macroView.style.display = 'none';
        valView.style.display = 'block';
        if (tabMacro) tabMacro.classList.remove('active');
        if (tabVal) tabVal.classList.add('active');
        fetchValuationData();
    }
}

async function triggerSync() {
    const btn = document.getElementById('sync-btn');
    if (btn) btn.innerText = "SYNCING...";
    try {
        const symbols = [
            "SPY", "DIA", "QQQ", "IWM",
            "%5EVIX", "%5ETNX",
            "XLC", "XLY", "XLP", "XLE", "XLF", "XLV", "XLI", "XLK", "XLB", "XLRE", "XLU",
            "GLD", "SLV"
        ];
        const data = await fetchMarketData(symbols);
        localStorage.setItem('surgicalData', JSON.stringify(data));
        renderDashboard(data);
    } catch (e) {
        console.error(e);
    }
    if (btn) btn.innerText = "Refresh Theatre";
}

// LOCAL VALUATION ENGINE DATA PARSER
async function fetchValuationData() {
    const tbody = document.getElementById('valuation-table-body');
    const statusEl = document.getElementById('valuation-sync-status');
    if (!tbody) return;

    try {
        const response = await fetch('market_valuations.json');
        if (!response.ok) throw new Error("Database offline");
        const data = await response.json();

        tbody.innerHTML = '';
        if (statusEl) {
            statusEl.innerText = "LOCAL PAYLOAD SYNCHRONIZED";
            statusEl.style.color = "#4ade80";
        }

        data.forEach(item => {
            const row = document.createElement('tr');
            row.style.borderBottom = "1px solid #111";

            let peClass = "";
            const fpe = parseFloat(item.forward_pe);
            if (!isNaN(fpe)) {
                if (fpe <= 12.0) peClass = "gap-pos";
                else if (fpe >= 25.0) peClass = "gap-neg";
            }

            const proxyBadge = item.proxy
                ? `<span style="font-size: 0.7em; color: #fbbf24; background: #1f1a00; border: 1px solid #473e0a; padding: 2px 6px; border-radius: 4px; margin-left: 8px; font-family: monospace;">PROXY: ${item.proxy}</span>`
                : "";

            row.innerHTML = `
                <td style="padding: 14px 12px; font-weight: bold; color: #fff; font-family: monospace; letter-spacing: 1px;">
                    ${item.symbol} ${proxyBadge}
                </td>
                <td style="padding: 14px 12px; font-family: monospace;">$${item.price}</td>
                <td style="padding: 14px 12px; font-family: monospace;">${item.trailing_pe}${item.trailing_pe !== 'N/A' && item.trailing_pe !== 'Error' ? 'x' : ''}</td>
                <td style="padding: 14px 12px; font-family: monospace;" class="${peClass}">${item.forward_pe}${item.forward_pe !== 'N/A' && item.forward_pe !== 'Error' ? 'x' : ''}</td>
                <td style="padding: 14px 12px; font-family: monospace;">${item.peg_ratio}</td>
                <td style="padding: 14px 12px;"><span style="background: #111; border: 1px solid #222; padding: 3px 8px; border-radius: 4px; font-family: monospace; color: #888;">${item.allocation}</span></td>
                <td style="padding: 14px 12px; color: #888; font-size: 0.9em;">${item.notes}</td>
            `;
            tbody.appendChild(row);
        });
    } catch (err) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; color: #ff5f5f; padding: 40px; font-weight: bold; font-family: monospace;">
                    ⚠️ OFFLINE: RUN python fetch_valuations.py TO COMPILE LOCAL DATASETS
                </td>
            </tr>`;
        if (statusEl) {
            statusEl.innerText = "DATA PAYLOAD OFFLINE";
            statusEl.style.color = "#ff5f5f";
        }
    }
}

function getTosBarStyle(percentage) {
    const pct = parseFloat(percentage);
    if (isNaN(pct)) return '';
    return pct >= 50
        ? `left: 50%; width: ${pct - 50}%; background: #007f4e; border-radius: 0 2px 2px 0;`
        : `left: ${pct}%; width: ${50 - pct}%; background: #b9001b; border-radius: 2px 0 0 2px;`;
}

function getRatingStyle(rating) {
    return indexConfigs.ratingStyles[String(rating)] || indexConfigs.ratingStyles["0"];
}

function renderDashboard(data) {
    if (!data || !data.indices) return;

    const tsEl = document.getElementById('timestamp');
    const bDate = document.getElementById('barometer-date');
    if (bDate) bDate.innerText = new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    const dir = data.masterDirective;
    const vixData = data.indices["VIX"];
    const tnxData = data.indices["TNX"];
    const gldData = data.indices["GLD"];
    const slvData = data.indices["SLV"];

    // 1. RENDER GATE 1 GO / NO-GO BANNER & TOS MASTER DIRECTIVE
    const gate1AlertBox = document.getElementById('gate1-alert');
    const headlineElement = document.getElementById('barometer-headline');
    const summaryEl = document.getElementById('gate1-summary-directive');

    if (dir && gate1AlertBox && headlineElement) {
        const isGo = dir.go;
        const isCaution = dir.tier === "CAUTION";

        const bannerColor = isGo ? "#4ade80" : (isCaution ? "#fbbf24" : "#ff5f5f");
        const bannerBg    = isGo ? "#091811" : (isCaution ? "#1f1908" : "#1c0b0e");
        const goTag       = isGo ? "🟢 GO — TRADE LONG" : (isCaution ? "🟡 CAUTION — HIGH 10Y" : "🔴 NO-GO — VIX RISING");

        gate1AlertBox.innerHTML = `${goTag} &nbsp;|&nbsp; TOS DIRECTIVE: <span style="text-decoration:underline;">${dir.label}</span> (${dir.dirAge} D)`;
        gate1AlertBox.style.cssText = `color:${bannerColor}; border:2px solid ${bannerColor}; background:${bannerBg}; padding:14px; border-radius:6px; font-weight:900; font-size:1.0em; letter-spacing:1px; text-align:center; margin-bottom:15px; box-shadow:0 0 14px ${isGo ? 'rgba(74,222,128,0.2)' : 'rgba(255,95,95,0.2)'};`;

        if (isGo) {
            headlineElement.innerText = dir.stateCode === 1
                ? "CALM MARKET: VIX & 10Y BOTH IN -2 DOWNTREND BELOW 10-HMA. FULL GREEN LIGHT FOR LONG ENTRIES."
                : "VIX ROLLING OVER BELOW 10-HMA: VOLATILITY SUBSIDING. FAVOR INDICES & SECTORS RATED +2 OR +1.";
        } else if (isCaution) {
            headlineElement.innerText = "VIX FALLING, BUT 10Y YIELD IS ABOVE 5.00% CEILING AND RISING. REDUCE POSITION SIZE.";
        } else {
            headlineElement.innerText = "VIX MIDPOINT RISING: VOLATILITY EXPANDING. STAND ASIDE OR PROTECT LONGS UNTIL VIX TURNS DOWN.";
        }
    }

    // 2. RENDER GATE 1 MACRO GRID (VIX & 10Y)
    const gate1MacroGrid = document.getElementById('gate1-macro-grid');
    if (gate1MacroGrid) {
        gate1MacroGrid.innerHTML = indexConfigs.macroProxies.map(item => {
            const val = data.indices[item.ticker];
            if (!val || !val.valid) return '';

            const rating = val.rating;
            const rStyle = getRatingStyle(rating);
            const isFavorable = rating < 0;
            const cardBorder = isFavorable ? "#4ade80" : "#ff5f5f";

            return `
            <div class="card" style="border: 1px solid ${cardBorder}; border-left: 4px solid ${rStyle.border};">
                <div>
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                        <h3 style="color:#aaa; margin:0; font-size:0.85em; letter-spacing:0.5px;">${item.ticker} <span style="font-size:0.75em; color:#666; font-weight:normal;">(${item.name})</span></h3>
                        <span style="background:${rStyle.bg}; color:${rStyle.text}; font-size:0.65em; font-weight:900; padding:2px 6px; border-radius:3px;">${rStyle.label}</span>
                    </div>
                    <div style="display:flex; align-items:baseline; gap:8px;">
                        <div class="price" style="color:${isFavorable ? '#4ade80' : '#ff5f5f'}; font-size:1.45em;">${item.prefix}${val.midpoint}${item.suffix}</div>
                        <span style="font-size:0.65em; color:#666;">MID (Close: ${item.prefix}${val.price}${item.suffix})</span>
                    </div>
                </div>
                <div>
                    <div class="tos-mini-track" style="height: 10px;">
                        <div class="tos-center-axis" style="left: 50%;"></div>
                        <div class="tos-fill-bar" style="${getTosBarStyle(val.currentPct)}"></div>
                    </div>
                    <div class="tos-labels" style="margin-bottom: 6px;">
                        <span>5D L: ${item.prefix}${val.weekLow}${item.suffix}</span>
                        <span>5D H: ${item.prefix}${val.weekHigh}${item.suffix}</span>
                    </div>
                </div>
                <div class="metrics" style="font-size:0.68em; margin-top:6px; border-top:1px solid #181818; padding-top:8px; display:flex; flex-direction:column; gap:5px;">
                    <div style="color:#666; display:flex; justify-content:space-between;">
                        <span>10-HMA (MID):</span>
                        <span style="color:#fff; font-weight:bold;">${item.prefix}${val.hma10}${item.suffix}</span>
                    </div>
                    <div style="color:#666; display:flex; justify-content:space-between;">
                        <span>MID vs 10-HMA:</span>
                        <span style="color:${val.priceAboveMA ? '#ff5f5f' : '#4ade80'}; font-weight:bold;">${val.priceAboveMA ? 'ABOVE HMA' : 'BELOW HMA'} (${val.score >= 0 ? '+' : ''}${val.score}%)</span>
                    </div>
                    <div style="color:#666; display:flex; justify-content:space-between;">
                        <span>MID DIRECTION:</span>
                        <span style="color:${val.isUp ? '#ff5f5f' : '#4ade80'}; font-weight:bold;">${val.isUp ? '▲ RISING' : '▼ FALLING'} (${val.midChangePct >= 0 ? '+' : ''}${val.midChangePct}%)</span>
                    </div>
                    <div style="color:#666; display:flex; justify-content:space-between; border-top:1px dashed #1f1f1f; padding-top:4px;">
                        <span>TIER AGE:</span>
                        <span style="color:#fff; font-weight:bold;">${val.trendAge}d</span>
                    </div>
                </div>
            </div>`;
        }).join('');
    }

    // 3. DIRECTIVE FOOTER IN GATE 1
    if (summaryEl && dir && vixData) {
        const vixDirText = `VIX DIRECTION: <strong style="color:${vixData.isUp ? '#ff5f5f' : '#4ade80'};">${vixData.isUp ? 'RISING ▲ (NO-GO)' : 'FALLING ▼ (GO)'}</strong>`;
        const vixHmaText = `VIX vs 10-HMA: <strong style="color:${vixData.priceAboveMA ? '#ff5f5f' : '#4ade80'};">${vixData.midpoint} vs ${vixData.hma10}</strong>`;
        const yldText    = `10Y YIELD (5.00% MAX): <strong style="color:${data.yield >= 5.0 ? '#ff5f5f' : '#4ade80'};">${data.yield.toFixed(2)}%</strong>`;

        summaryEl.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
            ${vixDirText}
            ${vixHmaText}
            ${yldText}
        </div>`;
        summaryEl.style.cssText = "border:1px solid #222; padding:12px 14px; border-radius:6px; font-size:0.82em; background:#090909; color:#aaa;";
    }

    // 4. GATE 2: YIELD FLOOR & HARD ASSETS (WITH 5D HIGH/LOW BAR & 10-HMA RATING)
    const us02yPrice = tnxData ? (data.yield * 0.93).toFixed(2) + "%" : "--";
    const isFloorHeld = tnxData ? (data.yield * 0.93) >= 3.75 : false;

    let gate2Html = `
    <div style="background:#111; padding:12px; border-radius:6px; border:1px solid #222; text-align:center; display:flex; flex-direction:column; justify-content:center; min-height:120px;">
        <div style="font-size:0.65em; color:#888; font-weight:bold; letter-spacing:1px; margin-bottom:4px;">3.75% US02Y FLOOR</div>
        <div style="font-size:1.3em; font-weight:bold; color:${isFloorHeld ? '#4ade80' : '#ff5f5f'}; margin-top:5px; letter-spacing:1px;">
            ${isFloorHeld ? 'HELD 💪' : 'BROKEN 🚨'}
        </div>
        <div style="font-size:0.6em; color:#666; margin-top:8px;">EST. 2Y: ${us02yPrice}</div>
    </div>`;

    const gate2Assets = [
        { label: "GOLD TRUST (GLD)", data: gldData },
        { label: "SILVER TRUST (SLV)", data: slvData }
    ];

    const gate2Grid = document.getElementById('gate2-grid');
    if (gate2Grid) {
        gate2Html += gate2Assets.map(asset => {
            const val = asset.data;
            if (!val) return '';
            const rStyle = getRatingStyle(val.rating);
            const pColor = val.rating > 0 ? "#4ade80" : "#ff5f5f";

            return `
            <div style="background:#111; padding:12px; border-radius:6px; border:1px solid #222; border-left:3px solid ${rStyle.border}; display:flex; flex-direction:column; justify-content:space-between;">
                <div>
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <span style="font-size:0.65em; color:#888; font-weight:bold;">${asset.label}</span>
                        <span style="background:${rStyle.bg}; color:${rStyle.text}; font-size:0.6em; font-weight:900; padding:1px 5px; border-radius:3px;">${val.rating > 0 ? '+' + val.rating : val.rating}</span>
                    </div>
                    <div style="font-size:1.25em; font-weight:bold; color:${pColor}; margin-top:5px;">$${val.price}</div>
                </div>
                <div>
                    <div class="tos-mini-track" style="height: 10px; margin-top:8px; margin-bottom:4px;">
                        <div class="tos-center-axis" style="left: 50%;"></div>
                        <div class="tos-fill-bar" style="${getTosBarStyle(val.currentPct)}"></div>
                    </div>
                    <div class="tos-labels" style="margin-bottom: 6px;">
                        <span>5D L: $${val.weekLow}</span>
                        <span>5D H: $${val.weekHigh}</span>
                    </div>
                    <div style="font-size:0.62em; border-top:1px solid #1c1c1c; padding-top:6px; color:#666; display:flex; justify-content:space-between;">
                        <span>10-HMA: <strong style="color:#fff;">$${val.hma10}</strong></span>
                        <span style="color:${val.priceAboveMA ? '#4ade80' : '#ff5f5f'}; font-weight:bold;">${val.priceAboveMA ? 'ABOVE' : 'BELOW'}</span>
                    </div>
                </div>
            </div>`;
        }).join('');

        gate2Grid.innerHTML = gate2Html;
    }

    if (tsEl) tsEl.innerText = "Last Intel Sync: " + data.ts;

    // 5. SECTOR ROTATION RANKING BAR (TOP 4 LEADERS BY HMA RATING & MOMENTUM)
    const flowGrid = document.getElementById('money-flow-rank');
    if (flowGrid && data.moneyFlow && data.moneyFlow.length > 0) {
        flowGrid.style.display = 'grid';
        const top4 = data.moneyFlow.slice(0, 4);
        flowGrid.innerHTML = top4.map((sec, idx) => {
            const val = data.indices[sec.ticker];
            const rStyle = getRatingStyle(val.rating);
            const isLeader = idx === 0 && val.rating === 2;
            return `
            <div class="flow-card ${val.rating > 0 ? 'flow-up' : 'flow-down'} ${isLeader ? 'leader' : ''}">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-weight:bold; font-size:0.95em;">#${idx + 1} ${sec.ticker}</span>
                    <span style="background:${rStyle.bg}; color:${rStyle.text}; font-size:0.65em; font-weight:900; padding:2px 6px; border-radius:3px;">${rStyle.label}</span>
                </div>
                <div style="font-size:0.7em; color:#888; margin-top:3px;">${indexConfigs.sectors[sec.ticker]}</div>
                <div class="score-val" style="color:${val.rating > 0 ? '#4ade80' : '#ff5f5f'}; font-size:1.3em;">${val.midChangePct >= 0 ? '+' : ''}${val.midChangePct}%</div>
                <div style="font-size:0.65em; color:#666;">vs 10-HMA: ${val.score >= 0 ? '+' : ''}${val.score}%</div>
            </div>`;
        }).join('');
    }

    // 6. CORE INDICES & BULLISH SECTORS GRID (PURE TECHNICAL HMA RATING + 5D HIGH/LOW GRAPH)
    const grid = document.getElementById('data-grid');
    if (grid) {
        const coreMarketTickers = indexConfigs.coreIndices;
        const sectorPool = Object.keys(indexConfigs.sectors);

        const activeSectors = sectorPool
            .filter(t => data.indices[t] && data.indices[t].rating > 0)
            .sort((a, b) => data.indices[b].rating - data.indices[a].rating || data.indices[b].score - data.indices[a].score);

        const orderedRenderSequence = [...coreMarketTickers, ...activeSectors];

        grid.innerHTML = orderedRenderSequence.map(ticker => {
            const val = data.indices[ticker];
            if (!val) return '';

            const isCoreIndex = coreMarketTickers.includes(ticker);
            const displayTitle = isCoreIndex
                ? `${ticker} <span style="color:#555; font-size:0.8em; font-weight:normal;">[INDEX]</span>`
                : `${ticker} <span style="font-size:0.75em; color:#666; font-weight:normal;">(${indexConfigs.sectors[ticker]})</span>`;

            const rStyle = getRatingStyle(val.rating);
            const isBullish = val.rating > 0;
            const priceColorClass = val.midChangePct >= 0 ? 'gap-pos' : 'gap-neg';
            const cardMomentumClass = isBullish ? 'up' : 'down';

            const cardBorderAccent = val.rating === 2
                ? "border: 1px solid #fbbf24; box-shadow: 0 0 12px rgba(251, 191, 36, 0.15);"
                : val.rating === 1
                    ? "border: 1px solid #4ade80;"
                    : val.rating === -2
                        ? "border: 1px solid #ff5f5f;"
                        : "border: 1px solid #2a1c1c;";

            return `
            <div class="card ${cardMomentumClass}" style="${cardBorderAccent}">
                <div>
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                        <h3 style="color:#aaa; margin:0; font-size:0.85em; letter-spacing:0.5px;">${displayTitle}</h3>
                        <span style="background:${rStyle.bg}; color:${rStyle.text}; font-size:0.65em; font-weight:900; padding:2px 6px; border-radius:3px;">${rStyle.label}</span>
                    </div>
                    <div style="display:flex; align-items:baseline; gap:8px;">
                        <div class="price ${priceColorClass}" style="font-size:1.4em; font-weight:bold;">$${val.price}</div>
                        <span style="font-size:0.68em; color:#777;">(${val.midChangePct >= 0 ? '+' : ''}${val.midChangePct}%)</span>
                    </div>
                </div>
                <div>
                    <div class="tos-mini-track" style="height: 12px;">
                        <div class="tos-center-axis" style="left: 50%;"></div>
                        <div class="tos-fill-bar" style="${getTosBarStyle(val.currentPct)}"></div>
                    </div>
                    <div class="tos-labels" style="margin-bottom: 6px;">
                        <span style="color:#666;">5D L: $${val.weekLow}</span>
                        <span style="color:#666;">5D H: $${val.weekHigh}</span>
                    </div>
                </div>
                <div class="metrics" style="font-size:0.68em; margin-top:8px; border-top:1px solid #151515; padding-top:8px; display:flex; flex-direction:column; gap:5px;">
                    <div style="color:#666; display:flex; justify-content:space-between; align-items:center;">
                        <span>MIDPOINT (O+C)/2:</span>
                        <span style="color:#fff; font-weight:bold;">$${val.midpoint}</span>
                    </div>
                    <div style="color:#666; display:flex; justify-content:space-between; align-items:center;">
                        <span>10-PERIOD HMA:</span>
                        <span style="color:#fff; font-weight:bold;">$${val.hma10}</span>
                    </div>
                    <div style="color:#666; display:flex; justify-content:space-between; align-items:center;">
                        <span>HMA SLOPE:</span>
                        <span style="color:${val.maRising ? '#4ade80' : '#ff5f5f'}; font-weight:bold;">${val.maRising ? '▲ RISING' : '▼ FALLING'}</span>
                    </div>
                    <div style="color:#666; display:flex; justify-content:space-between; align-items:center;">
                        <span>MID vs 10-HMA:</span>
                        <span style="color:${val.priceAboveMA ? '#4ade80' : '#ff5f5f'}; font-weight:bold;">${val.priceAboveMA ? 'ABOVE' : 'BELOW'} (${val.score >= 0 ? '+' : ''}${val.score}%)</span>
                    </div>
                    <div style="color:#666; display:flex; justify-content:space-between; align-items:center; border-top:1px dashed #1a1a1a; margin-top:2px; padding-top:4px;">
                        <span>RATING AGE:</span>
                        <span style="color:${isBullish ? '#4ade80' : '#ff5f5f'}; font-weight:bold; font-size:1.15em;">${val.trendAge}d</span>
                    </div>
                </div>
            </div>`;
        }).join('');
    }
}

window.onload = () => {
    const saved = localStorage.getItem('surgicalData');
    if (saved) {
        try {
            renderDashboard(JSON.parse(saved));
        } catch (e) {
            console.error(e);
        }
    }
    setTimeout(triggerSync, 400);
    setInterval(triggerSync, 5 * 60 * 1000);
    const syncBtn = document.getElementById('sync-btn');
    if (syncBtn) syncBtn.onclick = triggerSync;
};