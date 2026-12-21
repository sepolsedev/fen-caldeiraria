"use strict";
const $ = s => document.querySelector(s),
    main = $("#main"),
    fmt = (x, d = 2) => typeof x === "number" ? x.toLocaleString("pt-BR", {
        maximumFractionDigits: d
    }) : x,
    esc = s => String(s).replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    } [c])),
    get = (k, d) => {
        try {
            return JSON.parse(localStorage.getItem("fen-" + k)) ?? d
        } catch {
            return d
        }
    },
    put = (k, v) => {
        try {
            localStorage.setItem("fen-" + k, JSON.stringify(v));
            return true
        } catch {
            toast("Não foi possível salvar neste navegador.");
            return false
        }
    };
let projects = get("projects", []),
    inspections = get("inspections", []),
    view = "home",
    active = null,
    values = {},
    result = null,
    mode = "2d",
    angle = .65,
    zoom3 = 1,
    elev = .55,
    category = "Todas",
    editing = null;
const nav = [
    ["home", "⌂", "Visão geral"],
    ["catalog", "▦", "Calculadoras e peças"],
    ["learn", "▤", "Apostila técnica"],
    ["tables", "▥", "Tabelas de oficina"],
    ["maintenance", "⚙", "Manutenção"],
    ["projects", "▱", "Meus projetos"],
    ["about", "ⓘ", "Sobre e segurança"]
];
const NOVAS = ["chapeu", "cone_exc", "virola_furo", "duto_curva", "piramide_reg", "helicoide", "tampo"];
const titles = Object.fromEntries(nav.map(n => [n[0], n[2]]));

function toast(s) {
    let el = $("#toast");
    el.textContent = s;
    el.style.display = "block";
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.style.display = "none", 3200)
}

function btn(s, fn, kind = "ghost") {
    return '<button class="btn ' + kind + '" data-act="' + fn + '">' + s + '</button>'
}

function title(h, p, actions = "") {
    return '<div class="page-title"><div><h1>' + h + '</h1><p>' + p + '</p></div>' + actions + '</div>'
}

function card(t) {
    return '<button class="tool-card" data-tool="' + t.id + '"><span class="glyph"><canvas width="52" height="52" data-icon="' + t.id + '" aria-hidden="true"></canvas></span><span><b>' + t.name + (NOVAS.includes(t.id) ? '<span class="badge-new">NOVO</span>' : '') + '</b><p>' + t.desc + '</p><span class="cat">' + t.cat + '</span></span></button>'
}

function drawIcon(c, t) {
    let ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 52, 52);
    ctx.strokeStyle = "#1d68a5";
    ctx.fillStyle = "#e0edf7";
    ctx.lineWidth = 1.8;
    ctx.lineJoin = "round";
    let pp = (a, close = true) => {
        ctx.beginPath();
        a.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p));
        if (close) ctx.closePath();
        ctx.fill();
        ctx.stroke()
    };
    let ellipse = (x, y, rx, ry) => {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, P * 2);
        ctx.fill();
        ctx.stroke()
    };
    if (t.id === "helicoide") {
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(26, 4);
        ctx.lineTo(26, 48);
        ctx.stroke();
        ctx.strokeStyle = "#e97716";
        for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.ellipse(26, 10 + i * 11, 18, 5, -.25, 0, P);
            ctx.stroke()
        }
        return
    }
    if (t.id === "tampo" || t.id === "chapeu") {
        ctx.beginPath();
        if (t.id === "tampo") ctx.arc(26, 40, 20, P, 0);
        else {
            ctx.moveTo(6, 38);
            ctx.lineTo(26, 14);
            ctx.lineTo(46, 38)
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "#e97716";
        ctx.beginPath();
        ctx.moveTo(26, t.id === "tampo" ? 20 : 14);
        ctx.lineTo(26, 40);
        ctx.stroke();
        return
    }
    if (t.id === "virola_furo") {
        pp([
            [10, 10],
            [42, 10],
            [42, 42],
            [10, 42]
        ]);
        ctx.strokeStyle = "#e97716";
        ellipse(26, 26, 8, 10);
        return
    }
    if (["cilindro", "tanque", "corte", "cone", "cone_exc"].includes(t.id)) {
        let r = t.id === "cone" || t.id === "cone_exc" ? 10 : 16;
        pp([
            [10, 13],
            [26 - r, 13],
            [26 + r, 13],
            [43, 40],
            [9, 40]
        ]);
        ellipse(26, 40, 17, 5);
        pp([
            [26 - r, 13],
            [26 + r, 13],
            [43, 40],
            [9, 40]
        ]);
        ellipse(26, 13, r, 5);
        ctx.strokeStyle = "#e97716";
        ctx.beginPath();
        ctx.moveTo(26, 18);
        ctx.lineTo(26, 40);
        ctx.stroke()
    } else if (t.id === "flange") {
        ellipse(26, 26, 21, 21);
        ellipse(26, 26, 10, 10);
        ctx.fillStyle = "#e97716";
        for (let i = 0; i < 8; i++) {
            ctx.beginPath();
            ctx.arc(26 + 16 * cos(i * 45), 26 + 16 * sin(i * 45), 2.5, 0, 2 * P);
            ctx.fill()
        }
    } else if (t.id === "curva" || t.id === "boca" || t.id === "duto_curva") {
        if (t.id === "duto_curva") ctx.lineCap = "square";
        ctx.lineWidth = 9;
        ctx.strokeStyle = "#1d68a5";
        ctx.beginPath();
        ctx.moveTo(12, 44);
        ctx.lineTo(12, 24);
        ctx.quadraticCurveTo(12, 12, 26, 12);
        ctx.lineTo(44, 12);
        ctx.stroke();
        ctx.strokeStyle = "#e97716";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(8, 30);
        ctx.lineTo(20, 30);
        ctx.moveTo(28, 6);
        ctx.lineTo(28, 18);
        ctx.stroke()
    } else if (["quadrado", "piramide", "piramide_reg"].includes(t.id)) {
        pp([
            [8, 40],
            [38, 40],
            [46, 29],
            [16, 29]
        ]);
        pp([
            [8, 40],
            [16, 12],
            [36, 12],
            [38, 40]
        ]);
        ellipse(26, 12, 10, 4);
        ctx.strokeStyle = "#e97716";
        ctx.beginPath();
        ctx.moveTo(26, 16);
        ctx.lineTo(23, 39);
        ctx.stroke()
    } else if (t.id === "arco") {
        ctx.beginPath();
        ctx.arc(26, 36, 20, P * 1.05, P * 1.95);
        ctx.stroke();
        ctx.strokeStyle = "#e97716";
        ctx.beginPath();
        ctx.moveTo(6, 33);
        ctx.lineTo(46, 33);
        ctx.moveTo(26, 16);
        ctx.lineTo(26, 33);
        ctx.stroke()
    } else if (["triangulo", "trig", "vg", "offset"].includes(t.id)) {
        pp([
            [8, 42],
            [44, 42],
            [44, 9]
        ]);
        ctx.strokeStyle = "#e97716";
        ctx.beginPath();
        ctx.moveTo(35, 42);
        ctx.lineTo(35, 33);
        ctx.lineTo(44, 33);
        ctx.stroke()
    } else if (t.id === "dobra") {
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(9, 39);
        ctx.lineTo(31, 39);
        ctx.quadraticCurveTo(38, 39, 38, 32);
        ctx.lineTo(38, 8);
        ctx.stroke()
    } else {
        pp([
            [8, 15],
            [44, 15],
            [44, 38],
            [8, 38]
        ]);
        ctx.strokeStyle = "#e97716";
        for (let i = 14; i < 45; i += 7) {
            ctx.beginPath();
            ctx.moveTo(i, 15);
            ctx.lineTo(i, 24);
            ctx.stroke()
        }
    }
}

function icons() {
    document.querySelectorAll("[data-icon]").forEach(c => drawIcon(c, byId(c.dataset.icon)))
}

function navigate(v, toolId = null, saved = null) {
    view = v;
    $("#sidebar").classList.remove("open");
    window.scrollTo(0, 0);
    if (v === "tool") {
        active = byId(toolId);
        editing = saved?.id ?? null;
        values = Object.fromEntries(active.fields.map(f => [f.k, f.val]));
        if (saved) Object.keys(values).forEach(k => {
            if (saved.values[k] !== undefined) values[k] = saved.values[k]
        });
        mode = "2d";
        angle = .65;
        zoom3 = 1;
        elev = .55
    }
    render()
}

function render() {
    let current = view === "tool" ? "catalog" : view;
    $("#nav").innerHTML = nav.map(([id, ic, name]) => '<button data-nav="' + id + '" class="' + (current === id ? "active" : "") + '"><span class="ni">' + ic + '</span>' + name + '</button>').join("");
    $("#crumb").textContent = view === "tool" ? active.name : titles[view];
    if (view === "home") {
        home();
        if (deferredInstall) $("#install-bar")?.classList.add("show");
        if (isIOS && !isStandalone && !get("ios-ok", false)) $("#ios-bar")?.classList.add("show")
    }
    else if (view === "catalog") catalog();
    else if (view === "tool") tool();
    else if (view === "learn") learn();
    else if (view === "tables") tables();
    else if (view === "maintenance") maintenance();
    else if (view === "projects") projectPage();
    else if (view === "budget") budgetPage();
    else about();
    icons()
}

function home() {
    main.innerHTML = title("Visão geral", "Sua bancada digital de caldeiraria.") + '<div class="hero"><div class="hero-copy"><small>FEN CALDEIRARIA · SEPOLSE</small><h2>Do cálculo à planificação.</h2><p>Medidas, ângulos, traçados e conferências em uma única ferramenta de oficina.</p>' + btn("Abrir calculadoras", "catalog", "orange") + '</div><div class="hero-art"><img src="banner.jpg" alt="Fen Caldeiraria, Precisão em cada traçado, SEPOLSE"></div></div><div class="stats">' + [
        ["▦", tools.length, "Calculadoras disponíveis"],
        ["▱", projects.length, "Projetos salvos"],
        ["⚙", inspections.length, "Registros de inspeção"]
    ].map(([i, n, l]) => '<div class="stat"><span class="stat-icon">' + i + '</span><div><strong>' + n + '</strong>' + l + '</div></div>').join("") + '</div><div class="install-bar" id="ios-bar"><span><b>No iPhone:</b> toque em <svg width="16" height="20" viewBox="0 0 16 20" aria-label="Compartilhar" style="vertical-align:-4px"><path d="M8 1v11M4 5l4-4 4 4M3 9H1v10h14V9h-2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> <b>Compartilhar</b> e depois em <b>“Adicionar à Tela de Início”</b> para instalar o Fen Caldeiraria.</span><button class="btn ghost" data-act="iosclose">Entendi</button></div><div class="install-bar" id="install-bar"><span><b>Instale o Fen Caldeiraria</b> no celular ou no computador e use sem internet.</span><button class="btn orange" data-act="install">Instalar app</button></div><div class="section-head"><div><h2>Ferramentas de traçagem</h2><p>Escolha uma peça e informe as dimensões.</p></div>' + btn("Ver todas", "catalog") + '</div><div class="grid">' + ["quadrado", "cone", "curva", "boca", "tampo", "helicoide"].map(id => card(byId(id))).join("") + '</div><div class="section-head"><h2>Projetos recentes</h2>' + btn("Meus projetos", "projects") + '</div>' + projectList(projects.slice(0, 3));
}

function catalog() {
    main.innerHTML = title("Calculadoras e peças", "Selecione uma geometria ou ferramenta de oficina.") + '<div class="chips">' + ["Todas", "Planificação", "Geometria", "Fabricação", "Calculadoras", "Manutenção"].map(c => '<button class="chip ' + (category === c ? "active" : "") + '" data-cat="' + c + '">' + c + '</button>').join("") + '</div><div class="grid">' + tools.filter(t => category === "Todas" || t.cat === category).map(card).join("") + '</div>'
}

function fieldHTML(f) {
    let id = "field-" + f.k;
    return '<div class="field"><label for="' + id + '">' + f.label + (f.unit ? " (" + f.unit + ")" : "") + '</label>' + (f.options ? '<select id="' + id + '" data-field="' + f.k + '">' + f.options.map(([v, l]) => '<option value="' + v + '" ' + (Number(values[f.k]) === v ? "selected" : "") + '>' + l + '</option>').join("") + '</select>' : '<input id="' + id + '" data-field="' + f.k + '" type="number" inputmode="decimal" step="any" min="' + f.min + '" max="' + f.max + '" value="' + esc(values[f.k]) + '">') + '</div>'
}

function tool() {
    main.innerHTML = title(active.name, active.desc, btn("Voltar às ferramentas", "catalog")) + '<div class="work"><section class="card"><h2>Dimensões e parâmetros</h2><p class="muted">Altere os valores para recalcular.</p><div class="fields">' + active.fields.map(fieldHTML).join("") + '</div><div class="formula">' + active.formula + '</div><p class="note">' + active.note + '</p><div class="error" id="error" role="alert"></div><div class="toolbar no-print">' + btn("Restaurar exemplo", "reset") + btn("Salvar projeto", "save", "orange") + '</div></section><section class="card"><div class="visual-head"><h2>Resultados</h2><span class="tag">Cálculo geométrico</span></div><div class="results" id="results"></div><div id="drawing" hidden><div class="visual-head"><h3>Desenho técnico</h3><div class="seg"><button data-mode="2d" class="active">2D</button><button data-mode="3d" id="b3d">3D</button></div></div><div class="visual"><canvas id="canvas" aria-label="Visualização da geometria calculada"></canvas><div class="caption" id="caption"></div></div></div><div class="toolbar no-print">' + btn("Gabarito 1:1 (A4)", "gabarito", "orange") + btn("Adicionar ao orçamento", "addbudget") + btn("Copiar resultados", "copy") + btn("Imprimir / PDF", "print") + btn("SVG", "svg") + btn("DXF", "dxf") + '</div></section><section id="coordinates" class="card wide" hidden><div class="visual-head"><h2>Tabela de traçagem</h2>' + btn("Exportar CSV", "csv") + '</div><div class="table-box" id="coord-table"></div></section></div><div class="alert">Protótipo para estudo e conferência geométrica. Valide desenhos, tolerâncias e parâmetros com profissional responsável antes da fabricação.</div>';
    recalc();
    let c = $("#canvas"),
        pts = new Map(),
        pinch0 = 0,
        zoom0 = 1;
    const spread = () => {
        let a = [...pts.values()];
        return a.length > 1 ? Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) : 0
    };
    c.addEventListener("pointerdown", e => {
        if (mode !== "3d") return;
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        c.setPointerCapture(e.pointerId);
        if (pts.size === 2) {
            pinch0 = spread();
            zoom0 = zoom3
        }
    });
    c.addEventListener("pointermove", e => {
        if (!pts.has(e.pointerId)) return;
        let last = pts.get(e.pointerId);
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size >= 2) {
            if (pinch0 > 0) zoom3 = Math.max(.3, Math.min(8, zoom0 * spread() / pinch0))
        } else {
            angle += (e.clientX - last[0]) * .012;
            elev = Math.max(-1.45, Math.min(1.45, elev + (e.clientY - last[1]) * .009))
        }
        draw()
    });
    const up = e => {
        pts.delete(e.pointerId);
        if (pts.size < 2) pinch0 = 0
    };
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("wheel", e => {
        if (mode !== "3d") return;
        e.preventDefault();
        zoom3 = Math.max(.3, Math.min(8, zoom3 * Math.exp(-e.deltaY * .0015)));
        draw()
    }, {
        passive: false
    });
    c.addEventListener("dblclick", () => {
        if (mode !== "3d") return;
        angle = .65;
        elev = .55;
        zoom3 = 1;
        draw()
    });
}

function recalc() {
    try {
        result = calculate(active.id, values);
        $("#error").textContent = "";
        $("#results").innerHTML = result.results.map(r => '<div class="result"><span>' + r.name + '</span><strong>' + fmt(r.num, typeof r.num === "number" && Math.abs(r.num) < 1 ? 4 : 2) + ' <small>' + r.unit + '</small></strong></div>').join("");
        $("#drawing").hidden = !result.g;
        $("#coordinates").hidden = !result.table;
        $("#b3d").disabled = !result.g?.faces?.length;
        if (mode === "3d" && !result.g?.faces?.length) mode = "2d";
        if (result.table) $("#coord-table").innerHTML = table(result.table.heads, result.table.rows);
        document.querySelectorAll("[data-mode]").forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
        for (let a of ["save", "copy", "print", "svg", "dxf", "csv", "gabarito", "addbudget"]) {
            let b = $('[data-act="' + a + '"]');
            if (b) b.disabled = (a === "svg" || a === "dxf" || a === "gabarito") ? !result.g?.exportable : a === "csv" ? !result.table : a === "addbudget" ? !result.results.some(r => r.unit === "kg" && typeof r.num === "number") : false
        }
        if (result.g) requestAnimationFrame(draw)
    } catch (e) {
        result = null;
        $("#error").textContent = e.message;
        $("#results").innerHTML = '<p class="muted">Corrija os parâmetros para exibir os resultados.</p>';
        $("#drawing").hidden = true;
        $("#coordinates").hidden = true;
        document.querySelectorAll('[data-act="save"],[data-act="copy"],[data-act="print"],[data-act="svg"],[data-act="dxf"],[data-act="csv"],[data-act="gabarito"],[data-act="addbudget"]').forEach(b => b.disabled = true)
    }
}

function table(h, r) {
    return '<table><thead><tr>' + h.map(x => '<th>' + esc(x) + '</th>').join("") + '</tr></thead><tbody>' + r.map(row => '<tr>' + row.map(x => '<td>' + esc(fmt(x, 3)) + '</td>').join("") + '</tr>').join("") + '</tbody></table>'
}

function bounds(pts) {
    let xs = pts.map(p => p[0]),
        ys = pts.map(p => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

function draw() {
    if (!result?.g || view !== "tool") return;
    let c = $("#canvas"),
        w = c.clientWidth,
        h = c.clientHeight;
    if (!w || !h) return;
    let dpr = Math.min(devicePixelRatio || 1, 2);
    c.width = w * dpr;
    c.height = h * dpr;
    let ctx = c.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#102a43";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#24445f";
    ctx.lineWidth = .6;
    for (let x = 0; x < w; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke()
    }
    for (let y = 0; y < h; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke()
    }
    let g = result.g,
        ps, faces;
    let fixed = null;
    if (mode === "3d" && g.faces.length) {
        let all = g.faces.flat(),
            lo = [0, 1, 2].map(k => Math.min(...all.map(p => p[k]))),
            hi = [0, 1, 2].map(k => Math.max(...all.map(p => p[k]))),
            ctr = lo.map((v, k) => (v + hi[k]) / 2),
            rad3 = Math.max(...all.map(p => Math.hypot(p[0] - ctr[0], p[1] - ctr[1], p[2] - ctr[2]))) || 1;

        function project(p) {
            let q = [p[0] - ctr[0], p[1] - ctr[1], p[2] - ctr[2]],
                x = q[0] * Math.cos(angle) - q[1] * Math.sin(angle),
                y = q[0] * Math.sin(angle) + q[1] * Math.cos(angle);
            return [x, q[2] * Math.cos(elev) + y * Math.sin(elev), y * Math.cos(elev) - q[2] * Math.sin(elev)]
        }
        faces = g.faces.map(face => face.map(project)).sort((a, b) => b.reduce((s, p) => s + p[2], 0) / b.length - a.reduce((s, p) => s + p[2], 0) / a.length);
        ps = faces.flat();
        fixed = Math.min(w, h) / 2 / rad3 * .9 * zoom3
    } else {
        ps = g.paths.flatMap(p => p.pts)
    }
    if (!ps.length) return;
    let [x0, y0, x1, y1] = bounds(ps), pad = 35, scale = fixed || Math.min((w - pad * 2) / Math.max(x1 - x0, .001), (h - pad * 2) / Math.max(y1 - y0, .001)), cx0 = fixed ? 0 : (x0 + x1) / 2, cy0 = fixed ? 0 : (y0 + y1) / 2, map = p => [w / 2 + (p[0] - cx0) * scale, h / 2 - (p[1] - cy0) * scale];

    function strokePath(p, fill, stroke, close, dash = []) {
        ctx.beginPath();
        p.forEach((v, i) => {
            let xy = map(v);
            i ? ctx.lineTo(...xy) : ctx.moveTo(...xy)
        });
        if (close) ctx.closePath();
        ctx.setLineDash(dash);
        if (fill) {
            ctx.fillStyle = fill;
            ctx.fill()
        }
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.35;
        ctx.stroke();
        ctx.setLineDash([])
    }
    if (faces) {
        const L = [-.45, .62, -.64],
            Ln = Math.hypot(...L);
        faces.forEach(p => {
            let a = p[0],
                b = p[1],
                c2 = p[2],
                d = p[3] || p[2],
                u = [c2[0] - a[0], c2[1] - a[1], c2[2] - a[2]],
                v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
            if (!p[3]) v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
            let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
                nl = Math.hypot(...n) || 1,
                dif = Math.abs((n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / nl / Ln),
                face = Math.abs(n[2] / nl),
                I = .22 + .58 * dif + .2 * face;
            let col = 'rgb(' + Math.round(70 + 140 * I) + ',' + Math.round(92 + 140 * I) + ',' + Math.round(118 + 130 * I) + ')';
            ctx.beginPath();
            p.forEach((q, i) => {
                let xy = map(q);
                i ? ctx.lineTo(...xy) : ctx.moveTo(...xy)
            });
            ctx.closePath();
            ctx.fillStyle = col;
            ctx.fill();
            ctx.strokeStyle = col;
            ctx.lineWidth = .8;
            ctx.stroke()
        });
        $("#caption").textContent = "Vista 3D · arraste para girar · roda do mouse ou pinça para zoom · toque duplo para centralizar"
    } else {
        const COR = {
            cut: "#ff9c43",
            fold: "#63d69a",
            ref: "#84b7db",
            guide: "#84b7db"
        };
        g.paths.filter(p => p.type !== "cut").forEach(p => strokePath(p.pts, null, COR[p.type] || "#84b7db", p.close, [5, 4]));
        g.paths.filter(p => p.type === "cut").forEach(p => strokePath(p.pts, p.close ? "#55a6dc20" : null, COR.cut, p.close, []));
        (g.labels || []).forEach(l => {
            let [x, y] = map([l[0], l[1]]);
            ctx.font = "bold 13px system-ui, sans-serif";
            ctx.lineWidth = 4;
            ctx.strokeStyle = "#102a43";
            ctx.strokeText(l[2], x + 6, y - 6);
            ctx.fillStyle = "#ffffff";
            ctx.fillText(l[2], x + 6, y - 6);
            ctx.beginPath();
            ctx.arc(x, y, 3, 0, 2 * P);
            ctx.fill()
        });
        let cut = g.paths.filter(p => p.type === "cut").flatMap(p => p.pts);
        let bb = cut.length ? bounds(cut) : [x0, y0, x1, y1];
        ctx.fillStyle = "#b8d4ec";
        ctx.font = "12px monospace";
        ctx.fillText("VISTA 2D · " + fmt(bb[2] - bb[0], 1) + " × " + fmt(bb[3] - bb[1], 1) + " mm", 10, 17);
        $("#caption").innerHTML = g.exportable ? '<span class="legend-line"><span><i></i>corte</span>' + (g.paths.some(p => p.type === "fold") ? '<span><i class="fold"></i>dobra</span>' : '') + (g.paths.some(p => p.type === "ref" || p.type === "guide") ? '<span><i class="ref"></i>referência</span>' : '') + '<span>escala ajustada à tela · exportação em mm</span></span>' : "Vista de estudo · não é gabarito de corte"
    }
}

function reportText() {
    return active.name + "\n" + active.fields.map(f => f.label + ": " + values[f.k] + (f.unit ? " " + f.unit : "")).join("\n") + "\n\n" + result.results.map(r => r.name + ": " + fmt(r.num, 4) + " " + r.unit).join("\n") + "\n" + active.note
}

function download(name, data, type) {
    let a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], {
        type
    }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function exportGeometry(type) {
    if (!result?.g?.exportable) return;
    let paths = result.g.paths,
        pts = paths.flatMap(p => p.pts),
        [x0, y0, x1, y1] = bounds(pts);
    if (type === "svg") {
        let cor = {
                cut: "#000",
                fold: "#1a8f4f",
                ref: "#5a90b7",
                guide: "#5a90b7"
            },
            m = 5;
        let path = paths.map(p => '<polyline points="' + p.pts.concat(p.close ? [p.pts[0]] : []).map(q => q[0].toFixed(4) + ',' + (-q[1]).toFixed(4)).join(" ") + '" fill="none" stroke="' + (cor[p.type] || "#000") + '" stroke-width="0.25" ' + (p.type !== "cut" ? 'stroke-dasharray="3 2"' : '') + '/>').join("");
        let txt = (result.g.labels || []).map(l => '<text x="' + l[0].toFixed(3) + '" y="' + (-l[1]).toFixed(3) + '" font-family="Arial" font-size="' + Math.max(3, (x1 - x0) / 80).toFixed(2) + '" fill="#333">' + esc(l[2]) + '</text>').join("");
        download(active.id + ".svg", '<svg xmlns="http://www.w3.org/2000/svg" width="' + (x1 - x0 + 2 * m).toFixed(3) + 'mm" height="' + (y1 - y0 + 2 * m).toFixed(3) + 'mm" viewBox="' + [x0 - m, -y1 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m].map(q => q.toFixed(3)).join(" ") + '"><title>' + esc(active.name) + ' — Fen Caldeiraria (escala 1:1 em mm)</title>' + path + txt + '</svg>', "image/svg+xml")
    } else {
        let s = "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n";
        const LAYER = {
            cut: "CORTE",
            fold: "DOBRA",
            ref: "REFERENCIA"
        };
        paths.forEach(p => {
            let ly = LAYER[p.type];
            if (!ly) return;
            let q = p.pts.concat(p.close ? [p.pts[0]] : []);
            for (let i = 1; i < q.length; i++) {
                s += "0\nLINE\n8\n" + ly + "\n10\n" + q[i - 1][0].toFixed(4) + "\n20\n" + q[i - 1][1].toFixed(4) + "\n30\n0\n11\n" + q[i][0].toFixed(4) + "\n21\n" + q[i][1].toFixed(4) + "\n31\n0\n"
            }
        });
        (result.g.labels || []).forEach(l => {
            s += "0\nTEXT\n8\nTEXTO\n10\n" + l[0].toFixed(3) + "\n20\n" + l[1].toFixed(3) + "\n30\n0\n40\n" + Math.max(3, (x1 - x0) / 80).toFixed(2) + "\n1\n" + String(l[2]).normalize("NFD").replace(/[\u0300-\u036f]/g, "") + "\n"
        });
        download(active.id + ".dxf", s + "0\nENDSEC\n0\nEOF\n", "application/dxf")
    }
    toast("Arquivo geométrico exportado; confira escala e tolerâncias.")
}

function save() {
    if (!result) return;
    let prev = projects.find(p => p.id === editing),
        dlg = $("#dialog");
    dlg.innerHTML = '<h2>Salvar projeto</h2><p class="muted">Guarde os parâmetros neste navegador.</p><form id="save-form"><div class="field" style="margin-top:15px"><label for="projectname">Nome do projeto</label><input id="projectname" required maxlength="90" value="' + esc(prev?.name ?? active.name) + '"></div><div class="toolbar"><button type="button" class="btn ghost" data-act="close">Cancelar</button><button class="btn orange" type="submit">Salvar</button></div></form>';
    dlg.showModal();
    $("#save-form").onsubmit = e => {
        e.preventDefault();
        let name = $("#projectname").value.trim();
        if (!name) return;
        let p = {
            id: editing ?? Date.now().toString(36),
            name,
            tool: active.id,
            values: {
                ...values
            },
            date: new Date().toISOString()
        };
        let next = [p, ...projects.filter(x => x.id !== p.id)];
        if (put("projects", next)) {
            projects = next;
            editing = p.id;
            dlg.close();
            toast("Projeto salvo neste dispositivo.")
        }
    }
}

function projectList(ps) {
    return ps.length ? '<div class="list">' + ps.map(p => '<div class="list-row"><span class="stat-icon">▱</span><div class="grow"><b>' + esc(p.name) + '</b><small>' + esc(byId(p.tool)?.name ?? "Ferramenta") + ' · ' + new Date(p.date).toLocaleDateString("pt-BR") + '</small></div><button class="btn small ghost" data-open="' + esc(p.id) + '">Abrir</button><button class="btn small ghost" data-delete="' + esc(p.id) + '">Excluir</button></div>').join("") + '</div>' : '<div class="card empty">Nenhum projeto salvo. Abra uma calculadora e salve seus parâmetros.</div>'
}

function projectPage() {
    main.innerHTML = title("Meus projetos", "Cálculos salvos localmente para consulta e edição.", btn("Novo cálculo", "catalog", "orange")) + projectList(projects) + '<div class="toolbar">' + btn("Exportar backup JSON", "backup") + '</div><p class="note">Os registros ficam no armazenamento do navegador, sem sincronização com um servidor.</p>'
}
const chapters = [
    ["Geometria e trigonometria", "Como encontrar diagonais, ângulos e verdadeiras grandezas.", "triangulo", ["Use uma referência comum para todas as medições. No triângulo retângulo, a hipotenusa é a raiz quadrada da soma dos quadrados dos catetos.", "Seno, cosseno e tangente relacionam os lados e o ângulo agudo. A verdadeira grandeza espacial resulta da distância entre coordenadas XYZ.", "Exercício: calcule a diagonal para catetos de 300 e 400 mm. Resultado esperado: 500 mm."]],
    ["Virolas e cilindros", "Superfície média, perímetro e desenvolvimento retangular.", "cilindro", ["Uma virola ideal é uma superfície cilíndrica aberta em uma geratriz. Seu desenvolvimento lateral é retangular.", "Ao usar o diâmetro externo e assumir linha média, desconte uma espessura do diâmetro. Identifique folgas e sobremetais separadamente.", "Exercício: D externo 300 mm, espessura 3 mm e altura 500 mm; comprimento nominal ≈ 933,05 mm."]],
    ["Cones e troncos de cone", "Geratrizes, setores circulares e desenvolvimento radial.", "cone", ["A planificação ideal de um tronco de cone concêntrico é um setor de coroa circular. Os arcos precisam corresponder aos perímetros das duas bocas.", "Calcule a geratriz a partir da altura e da diferença dos raios. Utilize as dimensões médias de referência e confira o fechamento dos arcos."]],
    ["Cortes inclinados e curvas", "Ordenadas e divisão de geratrizes.", "corte", ["O corte plano inclinado de uma superfície cilíndrica forma uma curva periódica quando aberto. A tabela divide o perímetro em posições igualmente espaçadas.", "Para curvas de gomos, diferencie a quantidade de juntas das peças físicas de ponta e intermediárias."]],
    ["Interseções e boca de lobo", "Geometria de encaixe entre tubos.", "boca", ["Uma interseção entre tubos produz uma curva espacial de encontro. A calculadora aceita ramo a 90° ou inclinado, com o comprimento medido do eixo do tubo principal até a ponta reta do ramo. O furo no principal sai da calculadora “Virola com furo para derivação”.", "A escolha do diâmetro de referência altera a posição do contorno. Mantenha a convenção consistente com a superfície a marcar."]],
    ["Flanges e polígonos", "Divisão angular e posições de centros.", "flange", ["O círculo primitivo determina todos os centros dos furos. A distância de centro a centro é uma corda, diferente do comprimento do arco.", "Verifique folgas geométricas e consulte a especificação de projeto para resistência e bordas admissíveis."]],
    ["Transições e triangulação", "Quadrado para redondo, verdadeiras grandezas e o L das VG.", "quadrado", ["A transição de quadrado (ou retângulo) para redondo tem quatro triângulos planos, um em cada lado, e quatro leques cônicos, um em cada canto. Não existe fórmula direta: a peça é traçada pela triangulação.", "Divida a boca redonda em partes iguais (12 ou múltiplos de 4). Cada linha que liga um canto a um ponto da boca aparece encurtada nas vistas; o comprimento real — a verdadeira grandeza — é √(Δx² + Δy² + Δz²). No traçado à mão, esse é o “L das VG”: na horizontal a projeção da linha na planta, na vertical a altura.", "Na chapa, comece pela costura (meio de um lado, nunca no canto). Com o compasso aberto na VG, cruze arcos a partir do canto e, com a corda da divisão, a partir do ponto anterior da boca. Cada ponto nasce de dois arcos: um erro desloca todo o resto, por isso confira o perímetro da boca ao terminar.", "Na boca inclinada, o lado alto sobe sen(α)·raio e a boca, vista de cima, encolhe para cos(α)·raio. A calculadora já faz a conta e desenha a peça inteira ou as duas meias peças."]],
    ["Cone excêntrico, chapéu e reduções", "Peças cônicas e piramidais fora do eixo.", "cone_exc", ["No cone fora de centro as duas bocas são paralelas mas deslocadas. As geratrizes ficam com comprimentos diferentes e o traçado é feito por triangulação: geratriz e diagonal de cada divisão.", "O chapéu chinês é um cone sem boca menor: um disco com uma cunha retirada. Quanto mais raso, maior o setor.", "Na redução retangular cada face é um trapézio plano, por isso o gabarito é exato. Dobre até o ângulo ENTRE AS FACES, conferido com goniômetro."]],
    ["Helicoide e tampo em gomos", "Peças não desenvolvíveis: o gabarito e o conformado.", "helicoide", ["A aleta da rosca transportadora é desenvolvida como um anel com uma cunha. O gabarito acerta as duas bordas (hélice interna e externa); a área sobra um pouco e é absorvida ao abrir a volta até o passo.", "A esfera também não é desenvolvível. O tampo em gomos usa o meridiano em verdadeira grandeza e marca a largura de cada estação no arco do paralelo; o gomo precisa ser conformado em prensa ou a quente."]],
    ["Dobras e materiais", "Linha neutra, fator K e propriedades.", "dobra", ["O fator K indica a posição relativa da linha neutra na espessura. Seu valor varia com processo e material; um valor padrão não substitui ensaio.", "A massa é calculada pela multiplicação do volume pela densidade de referência."]],
    ["Inspeção e manutenção", "Registros de ocorrência, comparações e tendências.", "corrosao", ["Registre identificação do ativo, data, sintoma observado e medições. Use medições comparáveis para acompanhar alterações ao longo do tempo.", "Um diagnóstico por sintomas é uma hipótese de investigação, não uma autorização para reparo ou continuidade da operação. Encaminhe situações críticas ao responsável."]]
];

function learn() {
    main.innerHTML = title("Apostila técnica", "Fundamentos e exercícios conectados às calculadoras.") + '<div class="articles">' + chapters.map((c, i) => '<article class="card article-card"><h2>' + c[0] + '</h2><p>' + c[1] + '</p><button class="btn ghost" data-chapter="' + i + '">Estudar capítulo</button></article>').join("") + '</div>'
}

function chapter(i) {
    let c = chapters[i];
    main.innerHTML = title(c[0], c[1], btn("Voltar à apostila", "learn")) + '<article class="card article">' + c[3].map(p => '<p>' + p + '</p>').join("") + '<div class="toolbar"><button class="btn orange" data-tool="' + c[2] + '">Abrir calculadora relacionada</button></div></article>'
}

function tables() {
    main.innerHTML = title("Tabelas de oficina", "Valores de referência para consulta rápida.") + '<div class="split"><section class="card"><h2>Conversão de polegadas</h2><p class="muted">1 polegada equivale a 25,4 mm.</p><div class="table-box">' + table(["Fração", "Milímetros"], [
        [1, 16],
        [1, 8],
        [3, 16],
        [1, 4],
        [5, 16],
        [3, 8],
        [1, 2],
        [5, 8],
        [3, 4],
        [7, 8],
        [1, 1],
        [5, 4],
        [3, 2],
        [2, 1]
    ].map(([a, b]) => [b === 1 ? String(a) : a + "/" + b, a / b * 25.4])) + '</div></section><section class="card"><h2>Densidades aproximadas</h2><p class="muted">Valores teóricos; confirme a liga específica.</p><div class="table-box">' + table(["Material", "kg/m³"], [
        ["Aço carbono", 7850],
        ["Aço inox", 7900],
        ["Alumínio", 2700],
        ["Cobre", 8960]
    ]) + '</div><h2 style="margin-top:22px">Trigonometria</h2><div class="table-box">' + table(["Ângulo", "Seno", "Cosseno", "Tangente"], [15, 22.5, 30, 45, 60, 75].map(a => [a, sin(a), cos(a), tan(a)])) + '</div></section></div>'
}
const symptoms = {
    "Vazamento": "Investigar identificação da junta, localização, condições de operação e alinhamento.",
    "Trinca": "Registrar localização, extensão observada e histórico. Avaliação por inspeção qualificada.",
    "Corrosão": "Registrar região, medições de espessura e data para comparação.",
    "Vibração": "Registrar local, condições de operação e medições disponíveis.",
    "Empenamento": "Comparar medidas observadas com tolerâncias do desenho.",
    "Suporte danificado": "Identificar elemento, condição observada e evidências."
};

function maintenance() {
    main.innerHTML = title("Manutenção industrial", "Registre ocorrências e acompanhe medições.") + '<div class="split"><section class="card"><h2>Nova ocorrência</h2><p class="muted">Registro orientativo, sem diagnóstico definitivo.</p><form id="inspect-form"><div class="fields"><div class="field"><label for="asset">Peça / equipamento</label><input id="asset" required placeholder="Ex.: duto D-01"></div><div class="field"><label for="symptom">Ocorrência</label><select id="symptom">' + Object.keys(symptoms).map(s => '<option>' + s + '</option>').join("") + '</select></div><div class="field wide"><label for="obs">Observações</label><textarea id="obs" required placeholder="Local, medições, condição observada..."></textarea></div></div><div class="alert" id="guidance">' + Object.values(symptoms)[0] + '</div><p class="note">Não execute intervenção a partir de uma sugestão do app. Siga os procedimentos autorizados e acione o responsável.</p><div class="toolbar"><button class="btn orange" type="submit">Registrar ocorrência</button></div></form></section><section class="card"><h2>Monitor de corrosão</h2><p class="muted">Compare duas medições e calcule a variação média de espessura.</p><div class="toolbar"><button class="btn ghost" data-tool="corrosao">Abrir calculadora</button></div><h2 style="margin-top:24px">Histórico de ocorrências</h2><div class="list" style="margin-top:12px">' + (inspections.length ? inspections.map(i => '<div class="list-row"><div class="grow"><b>' + esc(i.asset) + '</b><small>' + esc(i.symptom) + ' · ' + new Date(i.date).toLocaleDateString("pt-BR") + '</small><p style="font-size:14px;margin-top:6px">' + esc(i.obs) + '</p></div><button class="btn small ghost" data-delinspection="' + i.id + '">Excluir</button></div>').join("") : '<p class="muted">Nenhuma ocorrência registrada.</p>') + '</div></section></div>';
    $("#symptom").onchange = e => $("#guidance").textContent = symptoms[e.target.value];
    $("#inspect-form").onsubmit = e => {
        e.preventDefault();
        let asset = $("#asset").value.trim(),
            obs = $("#obs").value.trim();
        if (!asset || !obs) return;
        let next = [{
            id: Date.now().toString(36),
            asset,
            obs,
            symptom: $("#symptom").value,
            date: new Date().toISOString()
        }, ...inspections];
        if (put("inspections", next)) {
            inspections = next;
            maintenance();
            toast("Ocorrência registrada.")
        }
    }
}

function about() {
    main.innerHTML = title("Sobre e segurança", "Fen Caldeiraria · protótipo v0.3.0") + '<section class="card article"><h2>Novidades da v0.3.0</h2><ul><li>Gabarito 1:1 em folhas A4, com mapa das folhas, cruzes de emenda e barra de 100 mm para conferir a escala.</li><li>Orçamento rápido: junte peças, informe os preços por quilo e gere o PDF ou o resumo para o WhatsApp.</li><li>Vista 3D com luz e sombra, zoom (roda do mouse ou pinça) e toque duplo para centralizar.</li><li>Curva de gomos e boca de lobo agora calculam área e massa.</li></ul><h2 style="margin-top:20px">Novidades da v0.2.0</h2><ul><li>Quadrado/retângulo para redondo com planificação completa (peça inteira ou meias peças), excêntrico e com boca inclinada, exportando SVG e DXF.</li><li>Peças novas: chapéu chinês, cone fora de centro, virola com furo para derivação, curva de duto retangular, tronco de pirâmide regular, helicoide e tampo esférico em gomos.</li><li>Boca de lobo com ângulo livre; curva de gomos com gabarito da ponta e do gomo inteiro; redução retangular inteira, excêntrica e com ângulo entre faces.</li><li>Escolha entre medidas por fora, pela linha média ou por dentro, com a conversão feita pelo app; chapa mínima calculada em cada planificação.</li><li>DXF com camadas CORTE, DOBRA, REFERENCIA e TEXTO; SVG em escala 1:1.</li><li>App instalável que funciona sem internet.</li></ul><h2 style="margin-top:20px">Escopo desta versão</h2><p>Ferramenta de cálculo, estudo geométrico e registros locais. As fórmulas e exportações ainda precisam de validação independente em CAD e em peças de teste.</p><p>Não dimensiona vasos de pressão, estruturas, soldas, dispositivos de içamento ou capacidade de componentes. Não substitui a avaliação de um profissional habilitado nem as normas e procedimentos da empresa.</p><h2 style="margin-top:20px">Base técnica</h2><p>Fórmulas clássicas de traçado de caldeiraria — linha neutra, desenvolvimento de superfícies, verdadeira grandeza e triangulação — conferidas com exemplos resolvidos de peças reais.</p><p>Interface, cálculos e explicações desenvolvidos para este protótipo. Desenhos de estudo e arquivos vetoriais são discretizados e não incluem parâmetros de fabricação automaticamente.</p></section>'
}
const actions = {
    catalog: () => navigate("catalog"),
    projects: () => navigate("projects"),
    learn: () => navigate("learn"),
    reset: () => {
        values = Object.fromEntries(active.fields.map(f => [f.k, f.val]));
        tool()
    },
    save,
    close: () => $("#dialog").close(),
    copy: async () => {
        if (!result) return;
        try {
            await navigator.clipboard.writeText(reportText());
            toast("Resultados copiados.")
        } catch {
            download(active.id + ".txt", reportText(), "text/plain")
        }
    },
    print: () => window.print(),
    iosclose: () => {
        put("ios-ok", true);
        $("#ios-bar")?.classList.remove("show")
    },
    install: async () => {
        if (!deferredInstall) {
            toast("Use o menu do navegador e escolha “Instalar app” ou “Adicionar à tela inicial”.");
            return
        }
        deferredInstall.prompt();
        try {
            await deferredInstall.userChoice
        } catch {}
        deferredInstall = null;
        $("#install-bar")?.classList.remove("show")
    },
    svg: () => exportGeometry("svg"),
    dxf: () => exportGeometry("dxf"),
    csv: () => {
        let t = result?.table;
        if (t) download(active.id + ".csv", "\uFEFF" + [t.heads, ...t.rows].map(row => row.map(x => '"' + fmt(x, 5).replace(/"/g, '""') + '"').join(";")).join("\n"), "text/csv;charset=utf-8")
    },
    backup: () => download("Fen_Caldeiraria_Backup.json", JSON.stringify({
        version: "0.3.0",
        projects,
        inspections
    }, null, 2), "application/json")
};
document.addEventListener("click", e => {
    let b = e.target.closest("button");
    if (!b) return;
    let d = b.dataset;
    if (d.nav) navigate(d.nav);
    if (d.tool) {
        navigate("tool", d.tool);
        $("#search-results").hidden = true;
        $("#search").value = ""
    }
    if (d.cat) {
        category = d.cat;
        catalog();
        icons()
    }
    if (d.act) actions[d.act]?.();
    if (d.mode && !b.disabled) {
        mode = d.mode;
        document.querySelectorAll("[data-mode]").forEach(x => x.classList.toggle("active", x.dataset.mode === mode));
        draw()
    }
    if (d.open) {
        let p = projects.find(x => x.id === d.open);
        if (p) navigate("tool", p.tool, p)
    }
    if (d.delete && confirm("Excluir este projeto?")) {
        let next = projects.filter(p => p.id !== d.delete);
        if (put("projects", next)) {
            projects = next;
            render()
        }
    }
    if (d.delinspection && confirm("Excluir esta ocorrência?")) {
        let next = inspections.filter(i => i.id !== d.delinspection);
        if (put("inspections", next)) {
            inspections = next;
            maintenance()
        }
    }
    if (d.chapter !== undefined) chapter(Number(d.chapter))
});
document.addEventListener("input", e => {
    if (e.target.dataset.field) {
        values[e.target.dataset.field] = e.target.value;
        recalc()
    }
});
$("#search").addEventListener("input", e => {
    let q = e.target.value.trim().toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, ""),
        box = $("#search-results");
    box.hidden = !q;
    if (q) {
        let matches = tools.filter(t => (t.name + " " + t.desc + " " + t.cat).toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").includes(q));
        box.innerHTML = matches.length ? matches.map(t => '<button data-tool="' + t.id + '">' + esc(t.name) + '</button>').join("") : '<p style="padding:10px;font-size:13px">Nenhuma ferramenta encontrada.</p>'
    }
});
document.addEventListener("click", e => {
    if (!e.target.closest(".search-box")) $("#search-results").hidden = true
});
$("#menu").onclick = () => $("#sidebar").classList.toggle("open");
$("#theme").onclick = () => {
    document.documentElement.classList.toggle("dark");
    put("dark", document.documentElement.classList.contains("dark"))
};
if (get("dark", false)) document.documentElement.classList.add("dark");
window.addEventListener("resize", () => {
    if (view === "tool") draw()
});
let deferredInstall = null;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    isStandalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    deferredInstall = e;
    $("#install-bar")?.classList.add("show")
});
render();