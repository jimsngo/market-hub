var indexConfigs = {
    metadata: {
        lastUpdated: "2026-12-08",
        type: "myMarketTiming Engine (Midpoint + 10-HMA 4-Tier Rating)"
    },
    // --- GATE 1 MACRO PROXIES ---
    macroProxies: [
        { ticker: "VIX", yahoo: "%5EVIX", name: "CBOE Spot Volatility", prefix: "", suffix: "" },
        { ticker: "TNX", yahoo: "%5ETNX", name: "10-Year Treasury Yield", prefix: "", suffix: "%" }
    ],
    // --- MASTER INDICES ---
    coreIndices: ["SPY", "DIA", "QQQ", "IWM"],
    // --- THE 11 SPDR SECTORS ---
    sectors: {
        "XLC": "Comm Services",
        "XLY": "Cons Discretionary",
        "XLP": "Consumer Staples",
        "XLE": "Energy",
        "XLF": "Financials",
        "XLV": "Health Care",
        "XLI": "Industrials",
        "XLK": "Technology",
        "XLB": "Materials",
        "XLRE": "Real Estate",
        "XLU": "Utilities"
    },
    // --- TOS 4-TIER COLOR PALETTE ---
    ratingStyles: {
        "2":  { label: "+2 STRONG UP",   bg: "#fbbf24", text: "#000000", border: "#fbbf24" }, // Color.YELLOW
        "1":  { label: "+1 SOFT UP",     bg: "#ccffcc", text: "#000000", border: "#4ade80" }, // CreateColor(204,255,204)
        "-1": { label: "-1 SOFT DOWN",   bg: "#ffcccc", text: "#000000", border: "#ff5f5f" }, // CreateColor(255,204,204)
        "-2": { label: "-2 STRONG DOWN", bg: "#ff3366", text: "#ffffff", border: "#ff3366" }, // Color.RED
        "0":  { label: "PAUSED / N/A",   bg: "#222222", text: "#888888", border: "#444444" }
    }
};