"use strict";
/* Fen Caldeiraria v0.2.0 — SEPOLSE
   Planificação por triangulação e peças de caldeiraria.
   Depende de engine.js (P, rad, deg, sin, cos, tan, hyp, f, sel, mat, R, req, line, rect, arc, circle, circle3, connect, rows, geom, wave, tools). */

/* ---------- vetores 3D ---------- */
const V3 = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    len: a => Math.hypot(a[0], a[1], a[2]),
    dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
};
const triArea = (a, b, c) => V3.len(V3.cross(V3.sub(b, a), V3.sub(c, a))) / 2;
const triNormal = (a, b, c) => {
    let n = V3.cross(V3.sub(b, a), V3.sub(c, a)),
        l = V3.len(n) || 1;
    return [n[0] / l, n[1] / l, n[2] / l]
};

/* ---------- campos comuns ---------- */
const medidaSel = (val = 0) => sel("m", "Medidas tomadas", val, [
    [0, "Por fora (faces externas)"],
    [1, "Pela linha média"],
    [2, "Por dentro (faces internas)"]
]);
/* diâmetro ou lado na linha média: por fora tira uma espessura, por dentro soma uma */
const toMid = (x, e, m) => m === 0 ? x - e : m === 2 ? x + e : x;
const divSel = (val = 16, list = [8, 12, 16, 24, 32, 48]) => sel("n", "Divisões", val, list.map(x => [x, String(x)]));
const mm1 = x => (Math.round(x * 10) / 10).toLocaleString("pt-BR", {
    maximumFractionDigits: 1
});
const sheetTxt = (w, h) => mm1(w) + " × " + mm1(h);

/* ---------- desdobrar uma corrente de triângulos (método da triangulação) ----------
   P: { id: [x,y,z] }  T: [[a,b,c], ...] — cada triângulo divide uma aresta com o anterior. */
function unfold(P, T) {
    const pos = {},
        d = (a, b) => V3.dist(P[a], P[b]);
    let [a, b, c] = T[0], ab = d(a, b), ac = d(a, c), bc = d(b, c);
    req(ab > 1e-9, "Geometria degenerada.");
    let x = (ab * ab + ac * ac - bc * bc) / (2 * ab);
    pos[a] = [0, 0];
    pos[b] = [ab, 0];
    pos[c] = [x, Math.sqrt(Math.max(ac * ac - x * x, 0))];
    for (let i = 1; i < T.length; i++) {
        let t = T[i],
            p = T[i - 1],
            com = t.filter(id => p.includes(id)),
            nv = t.find(id => !p.includes(id)),
            old = p.find(id => !t.includes(id));
        req(com.length === 2 && nv, "Corrente de triângulos inválida.");
        if (pos[nv]) continue;
        let [u, w] = com, pu = pos[u], pw = pos[w];
        let L = Math.hypot(pw[0] - pu[0], pw[1] - pu[1]);
        req(L > 1e-9, "Aresta nula na triangulação.");
        let du = d(u, nv),
            dw = d(w, nv),
            al = (L * L + du * du - dw * dw) / (2 * L),
            hh = Math.sqrt(Math.max(du * du - al * al, 0));
        let ex = (pw[0] - pu[0]) / L,
            ey = (pw[1] - pu[1]) / L,
            bx = pu[0] + ex * al,
            by = pu[1] + ey * al;
        let c1 = [bx - ey * hh, by + ex * hh],
            c2 = [bx + ey * hh, by - ex * hh];
        let side = q => (pw[0] - pu[0]) * (q[1] - pu[1]) - (pw[1] - pu[1]) * (q[0] - pu[0]);
        let so = side(pos[old]);
        pos[nv] = so === 0 ? c1 : (side(c1) * so < 0 ? c1 : c2);
    }
    return pos;
}

/* contorno (arestas usadas uma vez) em ordem, e arestas internas */
function netEdges(T) {
    const cnt = {},
        ed = {},
        key = (a, b) => a < b ? a + "|" + b : b + "|" + a;
    T.forEach((t, ti) => [
        [t[0], t[1]],
        [t[1], t[2]],
        [t[2], t[0]]
    ].forEach(([a, b]) => {
        let k = key(a, b);
        cnt[k] = (cnt[k] || 0) + 1;
        (ed[k] = ed[k] || {
            a,
            b,
            tris: []
        }).tris.push(ti)
    }));
    const boundary = [],
        inner = [];
    for (let k in cnt)(cnt[k] === 1 ? boundary : inner).push(ed[k]);
    const adj = {};
    boundary.forEach(e => {
        (adj[e.a] = adj[e.a] || []).push(e.b);
        (adj[e.b] = adj[e.b] || []).push(e.a)
    });
    let start = boundary[0].a,
        loop = [start],
        prev = null,
        cur = start;
    for (let guard = 0; guard < boundary.length + 2; guard++) {
        let nx = (adj[cur] || []).find(v => v !== prev && !(loop.length > 1 && v === loop[loop.length - 2] && adj[cur].length > 1 && false));
        if (nx === undefined || nx === start) break;
        loop.push(nx);
        prev = cur;
        cur = nx
    }
    return {
        loop,
        inner
    };
}

/* menor retângulo de chapa: gira o desenho e escolhe a menor área (largura ≥ altura) */
function bestRotation(pts) {
    let best = null;
    for (let a = 0; a < 180; a += 0.5) {
        let c = Math.cos(rad(a)),
            s = Math.sin(rad(a)),
            x0 = 1e18,
            x1 = -1e18,
            y0 = 1e18,
            y1 = -1e18;
        for (let p of pts) {
            let x = p[0] * c - p[1] * s,
                y = p[0] * s + p[1] * c;
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y
        }
        let w = x1 - x0,
            h = y1 - y0,
            A = w * h - (w >= h ? 1e-6 : 0);
        if (!best || A < best.A - 1e-9) best = {
            A,
            a,
            w,
            h
        }
    }
    if (best.h > best.w) best = {
        ...best,
        a: best.a + 90,
        w: best.h,
        h: best.w
    };
    return best.a;
}

/* gira caminhos/rótulos para a chapa mínima e leva o canto para (0,0) */
function fitSheet(paths, labels = [], rotate = true) {
    let cut = paths.filter(p => p.type === "cut").flatMap(p => p.pts);
    if (!cut.length) cut = paths.flatMap(p => p.pts);
    let a = rotate ? bestRotation(cut) : 0,
        c = Math.cos(rad(a)),
        s = Math.sin(rad(a)),
        tr = p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
    paths.forEach(p => p.pts = p.pts.map(tr));
    labels.forEach(l => {
        let q = tr([l[0], l[1]]);
        l[0] = q[0];
        l[1] = q[1]
    });
    cut = paths.filter(p => p.type === "cut").flatMap(p => p.pts);
    let x0 = Math.min(...cut.map(p => p[0])),
        y0 = Math.min(...cut.map(p => p[1])),
        x1 = Math.max(...cut.map(p => p[0])),
        y1 = Math.max(...cut.map(p => p[1]));
    paths.forEach(p => p.pts = p.pts.map(q => [q[0] - x0, q[1] - y0]));
    labels.forEach(l => {
        l[0] -= x0;
        l[1] -= y0
    });
    return {
        w: x1 - x0,
        h: y1 - y0
    };
}

/* monta a planificação de uma corrente de triângulos
   opt.fold(edge) → "fold" | "ref" | null  ·  opt.labels: {id: texto} */
function buildNet(P, T, opt = {}) {
    const pos = unfold(P, T),
        {
            loop,
            inner
        } = netEdges(T);
    const paths = [line(loop.map(id => pos[id]))];
    inner.forEach(e => {
        let type = opt.fold ? opt.fold(e, P, T) : null;
        if (type) paths.push(line([pos[e.a], pos[e.b]], false, type))
    });
    const labels = Object.entries(opt.labels || {}).filter(([id]) => pos[id]).map(([id, t]) => [pos[id][0], pos[id][1], t]);
    const area = T.reduce((s, t) => s + triArea(P[t[0]], P[t[1]], P[t[2]]), 0);
    return {
        paths,
        labels,
        area,
        pos
    };
}
/* várias peças lado a lado (meias peças, gomos) */
function layoutNets(nets, gap) {
    let paths = [],
        labels = [],
        x = 0,
        W = 0,
        H = 0,
        sizes = [];
    nets.forEach(n => {
        let sz = fitSheet(n.paths, n.labels);
        sizes.push(sz);
        n.paths.forEach(p => {
            p.pts = p.pts.map(q => [q[0] + x, q[1]]);
            paths.push(p)
        });
        n.labels.forEach(l => labels.push([l[0] + x, l[1], l[2]]));
        x += sz.w + gap;
        W = x - gap;
        H = Math.max(H, sz.h)
    });
    return {
        paths,
        labels,
        sizes,
        W,
        H
    };
}
/* arestas entre faces não coplanares viram linha de dobra */
const foldIfBent = (deg0 = 0.5) => (e, P, T) => {
    if (e.tris.length !== 2) return null;
    let n1 = triNormal(...T[e.tris[0]].map(i => P[i])),
        n2 = triNormal(...T[e.tris[1]].map(i => P[i]));
    return deg(Math.acos(Math.min(1, Math.abs(V3.dot(n1, n2))))) > deg0 ? "fold" : null;
};
const sector = (Ro, Ri, th) => Ri > 1e-9 ? line(arc(Ro, -th / 2, th / 2).concat(arc(Ri, th / 2, -th / 2))) : line([
    [0, 0], ...arc(Ro, -th / 2, th / 2)
]);
const shoelace = pts => Math.abs(pts.reduce((s, p, i) => {
    let q = pts[(i + 1) % pts.length];
    return s + p[0] * q[1] - q[0] * p[1]
}, 0)) / 2;
const massa = (aM2, e, rho) => aM2 * e * rho / 1000;
const LEG_NET = "Corte em laranja · dobra em verde · referência em azul";

/* ---------- peças ---------- */
const novasPecas = [

    /* CONE — substitui o anterior: aceita medidas externas e as duas convenções de espessura */
    {
        id: "cone",
        name: "Cone / redução concêntrica",
        cat: "Planificação",
        desc: "Setor de coroa: raios, ângulo, arcos e chapa mínima.",
        fields: [f("D", "Diâmetro maior", 1200, 1), f("d", "Diâmetro menor", 800, .1), f("h", "Altura vertical entre as bocas", 800, 1), f("e", "Espessura", 3, .01), sel("c", "Espessura no cone", 0, [
            [0, "Pela normal (medidas externas)"],
            [1, "Regra da oficina (e/2 no raio, medidas externas)"],
            [2, "Medidas já na linha média"]
        ]), sel("k", "Em quantas chapas", 1, [
            [1, "Uma (peça inteira)"],
            [2, "Duas"],
            [3, "Três"],
            [4, "Quatro"]
        ]), mat()],
        formula: "g = √(h² + ((D−d)/2)²)  |  δ = (e/2)·h/g  |  Ri = g·r₁/(r₂−r₁)  |  Re = Ri + g  |  θ = 360°·(r₂−r₁)/g",
        note: "h é a altura vertical, não a geratriz. Pela normal, cada boca recua (e/2)·cos α; a regra da oficina tira e/2 do raio e casa com a virola de mesmo diâmetro externo. Confira o arco de cada boca com trena flexível.",
        calc(v) {
            let {
                D,
                d,
                h,
                e,
                c,
                k,
                rho
            } = v;
            req(D > d, "O diâmetro maior deve superar o menor.");
            let g0 = hyp(h, (D - d) / 2),
                r1, r2;
            if (c === 0) {
                let dl = (e / 2) * h / g0;
                r1 = d / 2 - dl;
                r2 = D / 2 - dl
            } else if (c === 1) {
                r1 = (d - e) / 2;
                r2 = (D - e) / 2
            } else {
                r1 = d / 2;
                r2 = D / 2
            }
            req(r1 > 0, "Boca menor pequena demais para a espessura. Para cone sem boca, use o chapéu chinês.");
            req(r2 - r1 >= .5, "Conicidade mínima: diferença de diâmetros de 1 mm. Abaixo disso é uma virola.");
            let g = hyp(h, r2 - r1),
                Ri = g * r1 / (r2 - r1),
                Re = Ri + g,
                th = 360 * (r2 - r1) / g;
            let paths = [sector(Re, Ri, th)];
            for (let j = 1; j < k; j++) {
                let t = -th / 2 + th * j / k;
                paths.push(line([
                    [Ri * cos(t), Ri * sin(t)],
                    [Re * cos(t), Re * sin(t)]
                ], false, "ref"))
            }
            let sz = fitSheet(paths, [], true),
                A = P * (r1 + r2) * g / 1e6;
            return {
                results: [R("Raio externo do setor (Re)", Re), R("Raio interno do setor (Ri)", Ri), R("Ângulo do setor", th, "°"), R("Geratriz", g), R("Arco da boca maior", 2 * P * r2), R("Arco da boca menor", 2 * P * r1), R("Corda da boca maior", 2 * Re * sin(th / 2)), R("Ângulo de cada chapa", th / k, "°"), R("Chapa mínima", sheetTxt(sz.w, sz.h), "mm"), R("Área", A, "m²"), R("Massa", massa(A, e, rho), "kg")],
                g: geom(paths, connect(circle3(r2, 0), circle3(r1, h))),
                legend: LEG_NET,
                table: {
                    heads: ["Divisão", "Ângulo no setor (°)", "Corda desde a lateral, arco maior (mm)", "Corda desde a lateral, arco menor (mm)"],
                    rows: rows(12, i => {
                        let t = th * i / 12;
                        return [i, t, 2 * Re * sin(t / 2), 2 * Ri * sin(t / 2)]
                    })
                }
            }
        }
    },

    /* CHAPÉU CHINÊS */
    {
        id: "chapeu",
        name: "Chapéu chinês",
        cat: "Planificação",
        desc: "Cone sem boca menor: disco com uma cunha retirada.",
        fields: [f("D", "Diâmetro da borda", 200, 1), f("h", "Altura vertical (vértice à borda)", 50, .1), f("e", "Espessura", 3, .01), sel("c", "Espessura no cone", 0, [
            [0, "Pela normal (medidas externas)"],
            [1, "Regra da oficina (e/2 no raio)"],
            [2, "Medidas já na linha média"]
        ]), mat()],
        formula: "g = √((D/2)² + h²)  |  rm = D/2 − (e/2)·h/g  |  R = g − (e/2)·h/(D/2)  |  θ = 360°·rm/R",
        note: "Quanto mais raso o chapéu, mais o setor se aproxima do disco inteiro — setor acima de 300° é normal. h é a altura vertical; informar a geratriz deixa o chapéu mais alto e fechado.",
        calc(v) {
            let {
                D,
                h,
                e,
                c,
                rho
            } = v;
            let g = hyp(D / 2, h),
                rm, Rr;
            if (c === 0) {
                rm = D / 2 - (e / 2) * h / g;
                Rr = g - (e / 2) * h / (D / 2)
            } else if (c === 1) {
                rm = D / 2 - e / 2;
                Rr = hyp(rm, h)
            } else {
                rm = D / 2;
                Rr = g
            }
            req(rm > 0 && Rr > rm, "Confira diâmetro, altura e espessura.");
            let th = 360 * rm / Rr,
                paths = [sector(Rr, 0, th), line([
                    [0, 0],
                    [Rr, 0]
                ], false, "ref")],
                labels = [
                    [0, 0, "vértice"]
                ];
            let sz = fitSheet(paths, labels, true),
                A = P * rm * Rr / 1e6;
            return {
                results: [R("Raio do setor (compasso)", Rr), R("Ângulo do setor", th, "°"), R("Cunha a retirar", 360 - th, "°"), R("Abertura da cunha (corda)", 2 * Rr * sin((360 - th) / 2)), R("Arco da boca", 2 * P * rm), R("Geratriz externa", g), R("Chapa mínima", sheetTxt(sz.w, sz.h), "mm"), R("Área", A, "m²"), R("Massa", massa(A, e, rho), "kg")],
                g: Object.assign(geom(paths, connect(circle3(rm, 0), circle3(.001, h))), {
                    labels
                }),
                legend: LEG_NET
            }
        }
    },

    /* CONE FORA DE CENTRO */
    {
        id: "cone_exc",
        name: "Cone fora de centro",
        cat: "Planificação",
        desc: "Redução excêntrica: bocas paralelas com eixos deslocados.",
        fields: [f("D1", "Diâmetro da boca inferior", 800, 1), f("D2", "Diâmetro da boca superior", 1200, 1), f("h", "Altura vertical entre as bocas", 800, 1), f("s", "Deslocamento entre os eixos", 100, -1e7), divSel(16), f("e", "Espessura", 3, .01), medidaSel(0), mat()],
        formula: "triangulação: geratriz Gᵢ = √(h² + (s + (r₂−r₁)cos φ)² + ((r₂−r₁)sen φ)²)  |  diagonal Bᵢ→Tᵢ₊₁",
        note: "Deslocamento zero = redução concêntrica; deslocamento igual à diferença dos raios = excêntrica com um lado a prumo. A costura vai na geratriz mais curta. A tabela traz as geratrizes e diagonais para traçar à mão pelo método da triangulação.",
        calc(v) {
            let {
                D1,
                D2,
                h,
                s,
                n,
                e,
                m,
                rho
            } = v;
            let r1 = toMid(D1, e, m) / 2,
                r2 = toMid(D2, e, m) / 2;
            req(r1 > 0 && r2 > 0, "Diâmetros devem superar a espessura.");
            let dr = r2 - r1,
                seam = Math.abs(s + dr) <= Math.abs(s - dr) ? 0 : 180;
            let kk = Math.max(1, Math.ceil(96 / n)),
                M = n * kk,
                Pt = {},
                T = [];
            for (let i = 0; i <= M; i++) {
                let ph = seam + i * 360 / M;
                Pt["B" + i] = [r1 * cos(ph), r1 * sin(ph), 0];
                Pt["T" + i] = [s + r2 * cos(ph), r2 * sin(ph), h]
            }
            for (let i = 0; i < M; i++) T.push(["B" + i, "T" + i, "T" + (i + 1)], ["B" + i, "T" + (i + 1), "B" + (i + 1)]);
            let net = buildNet(Pt, T, {
                fold: e2 => {
                    let ids = [e2.a, e2.b].sort();
                    if (ids[0][0] === "B" && ids[1][0] === "T") {
                        let i = +ids[0].slice(1),
                            j = +ids[1].slice(1);
                        return i === j && i % kk === 0 ? "ref" : null
                    }
                    return null
                }
            });
            let sz = fitSheet(net.paths, net.labels),
                A = net.area / 1e6;
            let tbl = rows(n, i => {
                let a = "B" + i * kk,
                    b = "T" + i * kk,
                    b2 = "T" + Math.min(M, (i + 1) * kk);
                return [i, (seam + i * 360 / n) % 360, V3.dist(Pt[a], Pt[b]), i < n ? V3.dist(Pt[a], Pt[b2]) : "—"]
            });
            let G = tbl.map(r => r[2]);
            return {
                results: [R("Geratriz mais curta (costura)", Math.min(...G)), R("Geratriz mais longa", Math.max(...G)), R("Divisão da boca inferior (corda)", 2 * r1 * sin(180 / n)), R("Divisão da boca superior (corda)", 2 * r2 * sin(180 / n)), R("Perímetro inferior (linha média)", 2 * P * r1), R("Perímetro superior (linha média)", 2 * P * r2), R("Chapa mínima", sheetTxt(sz.w, sz.h), "mm"), R("Área", A, "m²"), R("Massa", massa(A, e, rho), "kg")],
                g: Object.assign(geom(net.paths, connect(circle3(r1, 0), circle3(r2, h).map(p => [p[0] + s, p[1], p[2]]))), {
                    labels: net.labels
                }),
                legend: LEG_NET,
                table: {
                    heads: ["Divisão", "Ângulo φ (°)", "Geratriz Bᵢ→Tᵢ (mm)", "Diagonal Bᵢ→Tᵢ₊₁ (mm)"],
                    rows: tbl
                }
            }
        }
    },

    /* BOCA DE LOBO / DERIVAÇÃO — substitui a de 90° */
    {
        id: "boca",
        name: "Boca de lobo (derivação)",
        cat: "Planificação",
        desc: "Ramo de tubo sobre outro, a 90° ou em ângulo.",
        fields: [f("d", "Diâmetro do ramo", 200, 1), f("D2", "Diâmetro do tubo principal", 400, 1), f("c", "Comprimento do ramo (eixo do principal à ponta)", 400, 1), f("a", "Ângulo entre os eixos", 90, 15, 90, "°"), divSel(16, [8, 12, 16, 24, 32, 48]), f("e", "Espessura", 6, .01), sel("mt", "Montagem do bocal", 0, [
            [0, "Assentado (por cima do furo)"],
            [1, "Embutido (entra no furo)"]
        ]), mat()],
        formula: "r = (d−e)/2  |  ℓ(φ) = c − [√(R² − (r·sen φ)²) − r·cos φ·cos α] / sen α  |  L = π(d−e)",
        note: "c vai do EIXO do principal até a ponta reta do ramo. É a interseção de dois cilindros, não uma senoide. Costura na geratriz de 0°, no alto do principal. Furo no principal: Ø interno do ramo (assentado) ou Ø externo (embutido) — use a virola com furo.",
        calc(v) {
            let {
                d,
                D2,
                c,
                a,
                n,
                e,
                mt,
                rho
            } = v;
            req(d <= D2, "O ramo não pode ser maior que o tubo principal.");
            let r = (d - e) / 2,
                Rr = mt === 0 ? D2 / 2 : D2 / 2 - e;
            req(r > 0 && Rr >= r, "Confira diâmetros e espessura.");
            let tt = ph => (Math.sqrt(Math.max(0, Rr * Rr - (r * sin(ph)) ** 2)) - r * cos(ph) * cos(a)) / sin(a),
                l = ph => c - tt(ph),
                L = 2 * P * r;
            let ys = rows(144, i => l(i * 2.5));
            req(Math.min(...ys) > 0, "Comprimento curto demais: a boca não fecha. A 90°, c precisa ser maior que o raio do principal.");
            let paths = [wave(L, ys)];
            for (let i = 1; i < n; i++) paths.push(line([
                [i * L / n, 0],
                [i * L / n, l(i * 360 / n)]
            ], false, "ref"));
            /* 3D: ramo + trecho do principal */
            let au = [cos(a), 0, sin(a)],
                uu = [-sin(a), 0, cos(a)],
                ring = t => Array.from({
                    length: 36
                }, (_, k) => {
                    let ph = k * 10,
                        T0 = t === null ? tt(ph) : t;
                    return [T0 * au[0] + r * cos(ph) * uu[0], r * sin(ph), T0 * au[2] + r * cos(ph) * uu[2]]
                }),
                Lm = Math.max(D2, d * 1.6),
                mainRing = x => Array.from({
                    length: 36
                }, (_, k) => [x, Rr * sin(k * 10), Rr * cos(k * 10)]);
            let faces = connect(mainRing(-Lm), mainRing(Lm)).concat(connect(ring(null), ring(c)));
            return {
                results: [R("Comprimento da chapa (π·(d−e))", L), R("Geratriz mais curta", Math.min(...ys)), R("Geratriz mais longa", Math.max(...ys)), R("Profundidade da boca", Math.max(...ys) - Math.min(...ys)), R("Passo das divisões", L / n), R("Furo no principal (Ø)", mt === 0 ? d - 2 * e : d), R("Chapa", sheetTxt(L, Math.max(...ys)), "mm"), R("Área do ramo", L * ys.slice(0, -1).reduce((s0, y0) => s0 + y0, 0) / 144 / 1e6, "m²"), R("Massa do ramo", massa(L * ys.slice(0, -1).reduce((s0, y0) => s0 + y0, 0) / 144 / 1e6, e, rho), "kg")],
                g: geom(paths, faces),
                legend: LEG_NET,
                table: {
                    heads: ["Divisão", "Ângulo φ (°)", "Posição na chapa (mm)", "Altura da geratriz ℓ (mm)"],
                    rows: rows(n, i => [i + 1, i * 360 / n, i * L / n, l(i * 360 / n)])
                }
            }
        }
    },

    /* VIROLA COM FURO PARA DERIVAÇÃO */
    {
        id: "virola_furo",
        name: "Virola com furo para derivação",
        cat: "Planificação",
        desc: "Chapa do tubo principal com o recorte do furo no lugar.",
        fields: [f("D", "Diâmetro da virola", 400, 1), f("L", "Comprimento da virola", 600, 1), f("df", "Diâmetro do furo", 200, 1), f("a", "Ângulo do ramo com o eixo da virola", 90, 15, 90, "°"), f("e", "Espessura", 6, .01), medidaSel(0), mat()],
        formula: "W = π·Dm  |  X(φ) = W/2 + Rm·asen(rf·sen φ / Rm)  |  Y(φ) pela interseção do ramo com a virola",
        note: "O furo sai centrado na chapa, do lado oposto à costura. Diâmetro do furo: o interno do ramo (d − 2e) no bocal assentado; o externo (d) no embutido. Confira com o gabarito do ramo antes de cortar.",
        calc(v) {
            let {
                D,
                L,
                df,
                a,
                e,
                m,
                rho
            } = v;
            let Rm = toMid(D, e, m) / 2,
                rf = df / 2;
            req(Rm > 0, "Diâmetro deve superar a espessura.");
            req(rf < Rm * .999, "O furo deve ser menor que a virola.");
            let W = 2 * P * Rm,
                hole = rows(143, i => {
                    let ph = i * 2.5,
                        x = rf * sin(ph),
                        z = Math.sqrt(Rm * Rm - x * x),
                        t = (z + rf * cos(ph) * cos(a)) / sin(a);
                    return [Rm * Math.asin(x / Rm), t * cos(a) + rf * cos(ph) * sin(a)]
                }).slice(0, 144);
            let ys = hole.map(p => p[1]),
                yc = (Math.max(...ys) + Math.min(...ys)) / 2,
                hh = Math.max(...ys) - Math.min(...ys),
                xs = hole.map(p => p[0]),
                ww = Math.max(...xs) - Math.min(...xs);
            req(hh < L - 1, "O furo não cabe no comprimento da virola.");
            let H = hole.map(p => [W / 2 + p[0], L / 2 + p[1] - yc]);
            let paths = [rect(W, L), line(H), line([
                [W / 2, 0],
                [W / 2, L]
            ], false, "ref"), line([
                [0, L / 2],
                [W, L / 2]
            ], false, "ref")];
            let Ah = shoelace(H),
                A = (W * L - Ah) / 1e6;
            return {
                results: [R("Chapa", sheetTxt(W, L), "mm"), R("Largura do furo na chapa", ww), R("Altura do furo na chapa", hh), R("Área do furo", Ah / 1e6, "m²"), R("Área líquida", A, "m²"), R("Massa", massa(A, e, rho), "kg")],
                g: Object.assign(geom(paths, connect(circle3(Rm, 0), circle3(Rm, L))), {
                    labels: [
                        [W / 2, L / 2, "centro do furo"]
                    ]
                }),
                legend: LEG_NET,
                table: {
                    heads: ["Ponto", "Ângulo φ (°)", "X a partir do centro (mm)", "Y a partir do centro (mm)"],
                    rows: rows(15, i => {
                        let p = hole[i * 9];
                        return [i + 1, i * 22.5, p[0], p[1] - yc]
                    }).slice(0, 16)
                }
            }
        }
    },

    /* CURVA DE GOMOS — substitui: espessura e os dois gabaritos */
    {
        id: "curva",
        name: "Curva de gomos",
        cat: "Planificação",
        desc: "Cotovelo segmentado: gabarito da ponta e do gomo inteiro.",
        fields: [f("D", "Diâmetro do tubo", 800, 1), f("e", "Espessura", 10, .01), medidaSel(0), f("R", "Raio da curva (ao eixo)", 1200, 1), f("a", "Ângulo total da curva", 90, 1, 180, "°"), f("j", "Número de gomos (segmentos angulares)", 3, 1, 30, "un"), divSel(16), mat()],
        formula: "β = α/(2·gomos)  |  y(φ) = (R + r·cos φ)·tan β, φ = 0 no dorso  |  L = π·Dm",
        note: "Gomos = segmentos angulares. Saem 2 pontas (meio gomo) e (gomos − 1) inteiros. A curva clássica de “3 gomos e 2 meios” é gomos = 4. Costura na garganta (solda mais curta); para desencontrar as costuras, risque um gomo sim, um não a partir do dorso — não gire o gomo meia volta.",
        calc(v) {
            let {
                D,
                e,
                m,
                R: rr,
                a,
                j,
                n,
                rho
            } = v;
            req(Number.isInteger(j), "Informe um número inteiro de gomos.");
            let r = toMid(D, e, m) / 2;
            req(r > 0, "Diâmetro deve superar a espessura.");
            req(rr > r, "O raio da curva deve superar o raio do tubo.");
            let b = a / (2 * j);
            req(b < 89, "Divida a curva em mais gomos.");
            let L = 2 * P * r,
                y = ph => (rr - r * cos(ph)) * tan(b),
                N = 144,
                ys = rows(N, i => y(i * 360 / N)),
                ymax = y(180),
                gap = ymax * .35 + 20;
            let ponta = wave(L, ys),
                inteiroTop = ys.map((q, i) => [L * i / N, ymax + gap + ymax + q]),
                inteiroBot = ys.map((q, i) => [L * i / N, ymax + gap + ymax - q]);
            let inteiro = line(inteiroBot.concat(inteiroTop.slice().reverse()));
            let paths = [ponta, j > 1 ? inteiro : null, line([
                [0, ymax + gap + ymax],
                [L, ymax + gap + ymax]
            ], false, "ref")].filter(Boolean);
            if (j <= 1) paths.pop();
            let faces = [],
                rings = rows(j, i => {
                    let a0 = (-a / 2 + a * i / j),
                        cx = rr * cos(a0),
                        cz = rr * sin(a0);
                    return Array.from({
                        length: 36
                    }, (_, k) => {
                        let p = k * 10;
                        return [cx + r * cos(p) * cos(a0), r * sin(p), cz + r * cos(p) * sin(a0)]
                    })
                });
            for (let i = 0; i < j; i++) faces.push(...connect(rings[i], rings[i + 1]));
            return {
                results: [R("Meia esquadria β", b, "°"), R("Ponta: garganta", y(0)), R("Ponta: dorso", ymax), R("Gomo inteiro: garganta", 2 * y(0)), R("Gomo inteiro: dorso", 2 * ymax), R("Comprimento da chapa", L), R("Chapa da ponta (cortar 2)", sheetTxt(L, ymax), "mm"), R("Chapa do gomo inteiro (cortar " + (j - 1) + ")", j > 1 ? sheetTxt(L, 2 * ymax) : "—", "mm"), R("Área total da curva", 2 * P * r * 2 * j * rr * tan(b) / 1e6, "m²"), R("Massa total", massa(2 * P * r * 2 * j * rr * tan(b) / 1e6, e, rho), "kg")],
                g: Object.assign(geom(paths, faces), {
                    labels: [
                        [L / 2, ymax * .45, "PONTA ×2"], ...(j > 1 ? [
                            [L / 2, 2 * ymax + gap, "GOMO INTEIRO ×" + (j - 1)]
                        ] : [])
                    ]
                }),
                legend: "Embaixo a ponta, em cima o gomo inteiro · corte em laranja",
                table: {
                    heads: ["Divisão", "Posição na chapa (mm)", "Altura da ponta (mm)", "Altura do gomo inteiro (mm)"],
                    rows: rows(n, i => [i + 1, i * L / n, y(i * 360 / n), 2 * y(i * 360 / n)])
                }
            }
        }
    },

    /* CURVA DE DUTO RETANGULAR */
    {
        id: "duto_curva",
        name: "Curva de duto retangular",
        cat: "Planificação",
        desc: "Cotovelo de gomos em seção retangular, com linhas de dobra.",
        fields: [f("R", "Raio até o eixo da curva", 800, 1), f("W", "Lado entre garganta e calcanhar", 500, 1), f("H", "Lado entre as faces laterais", 300, 1), f("a", "Ângulo total da curva", 90, 1, 180, "°"), f("j", "Número de gomos (segmentos angulares)", 3, 1, 30, "un"), f("e", "Espessura", 1.5, .01), medidaSel(0), mat()],
        formula: "β = α/(2·gomos)  |  altura = ρ·tan β  |  ρ = R ∓ (W−e)/2 na garganta / calcanhar",
        note: "Mesma conta da curva redonda: a distância ao eixo da curva é constante na garganta e no calcanhar e varia em reta nas faces laterais. Costura no meio da garganta. Dobra a 90° entre faces; com raio de dobra, desconte conforme a sua ferramenta.",
        calc(v) {
            let {
                R: rr,
                W,
                H,
                a,
                j,
                e,
                m,
                rho
            } = v;
            req(Number.isInteger(j), "Informe um número inteiro de gomos.");
            let Wm = toMid(W, e, m),
                Hm = toMid(H, e, m);
            req(Wm > 0 && Hm > 0, "Lados devem superar a espessura.");
            req(rr > Wm / 2, "O raio deve superar meio lado W.");
            let b = a / (2 * j);
            req(b < 89, "Divida a curva em mais gomos.");
            let tb = tan(b),
                rg = rr - Wm / 2,
                rc = rr + Wm / 2,
                x = [0, Hm / 2, Hm / 2 + Wm, 1.5 * Hm + Wm, 1.5 * Hm + 2 * Wm, 2 * Hm + 2 * Wm],
                yv = [rg, rg, rc, rc, rg, rg].map(q => q * tb),
                Lt = x[5],
                ymax = rc * tb,
                gap = ymax * .35 + 20,
                y0 = 2 * ymax + gap;
            let ponta = line([
                [0, 0],
                [Lt, 0], ...x.map((q, i) => [q, yv[i]]).reverse()
            ]);
            let inteiro = line(x.map((q, i) => [q, y0 - yv[i]]).concat(x.map((q, i) => [q, y0 + yv[i]]).reverse()));
            let paths = [ponta];
            if (j > 1) paths.push(inteiro);
            for (let i = 1; i < 5; i++) {
                paths.push(line([
                    [x[i], 0],
                    [x[i], yv[i]]
                ], false, "fold"));
                if (j > 1) paths.push(line([
                    [x[i], y0 - yv[i]],
                    [x[i], y0 + yv[i]]
                ], false, "fold"))
            }
            let rect3 = ang => [
                    [rg, -Hm / 2],
                    [rc, -Hm / 2],
                    [rc, Hm / 2],
                    [rg, Hm / 2]
                ].map(([q, yy]) => [q * cos(ang), yy, q * sin(ang)]),
                faces = [];
            for (let i = 0; i < j; i++) faces.push(...connect(rect3(-a / 2 + a * i / j), rect3(-a / 2 + a * (i + 1) / j)));
            let Ap = (Hm * rg * tb + Wm * (rg + rc) / 2 * tb * 2 + Hm * rc * tb) / 1e6,
                Atot = Ap * 2 + Ap * 2 * (j - 1);
            return {
                results: [R("Meia esquadria β", b, "°"), R("Altura na garganta (ponta)", rg * tb), R("Altura no calcanhar (ponta)", ymax), R("Comprimento da chapa", Lt), R("Chapa da ponta (cortar 2)", sheetTxt(Lt, ymax), "mm"), R("Chapa do gomo inteiro (cortar " + (j - 1) + ")", j > 1 ? sheetTxt(Lt, 2 * ymax) : "—", "mm"), R("Ângulo entre faces", 90, "°"), R("Área total da curva", Atot, "m²"), R("Massa total", massa(Atot, e, rho), "kg")],
                g: Object.assign(geom(paths, faces), {
                    labels: [
                        [Lt / 2, ymax * .4, "PONTA ×2"], ...(j > 1 ? [
                            [Lt / 2, y0, "GOMO INTEIRO ×" + (j - 1)]
                        ] : [])
                    ]
                }),
                legend: LEG_NET,
                table: {
                    heads: ["Ponto", "Posição na chapa (mm)", "Altura da ponta (mm)", "Altura do gomo inteiro (mm)"],
                    rows: x.map((q, i) => [i + 1, q, yv[i], 2 * yv[i]])
                }
            }
        }
    },

    /* QUADRADO / RETÂNGULO PARA REDONDO — substitui: planificação completa */
    {
        id: "quadrado",
        name: "Quadrado / retângulo para redondo",
        cat: "Planificação",
        desc: "Concêntrico, excêntrico ou com boca inclinada; peça inteira ou meias.",
        fields: [f("X", "Lado X da base", 60, 1), f("Y", "Lado Y da base", 60, 1), f("D", "Diâmetro da boca redonda", 40, 1), f("h", "Altura até o centro da boca", 80, 1), f("dx", "Deslocamento da boca em X", 0, -1e7), f("dy", "Deslocamento da boca em Y", 0, -1e7), f("al", "Inclinação da boca (0 = reta)", 30, -60, 60, "°"), divSel(12, [8, 12, 16, 20, 24, 32, 48]), sel("pt", "Em quantas chapas", 1, [
            [1, "Uma (peça inteira)"],
            [2, "Duas meias peças"]
        ]), f("e", "Espessura", 2, .01), medidaSel(1), mat()],
        formula: "ponto da boca: (r·cos φ·cos α + dx, r·sen φ + dy, h + r·cos φ·sen α)  |  VG = √(Δx² + Δy² + Δz²)  |  triangulação canto a canto",
        note: "Quatro triângulos planos nos lados e quatro leques nos cantos. A boca sobe do lado +X quando a inclinação é positiva. Cantos A e D ficam no lado +X. Costura no meio do lado −X (e do lado +X nas meias peças) — nunca nos cantos. Ligue os pontos da boca com régua flexível.",
        calc(v) {
            let {
                X,
                Y,
                D,
                h,
                dx,
                dy,
                al,
                n,
                pt,
                e,
                m,
                rho
            } = v;
            req(n % 4 === 0, "Selecione divisões múltiplas de 4.");
            let a = toMid(X, e, m) / 2,
                b = toMid(Y, e, m) / 2,
                r = toMid(D, e, m) / 2;
            req(a > 0 && b > 0 && r > 0, "Medidas devem superar a espessura.");
            req(h - Math.abs(r * sin(al)) > 0, "A boca cruza o plano da base: aumente a altura ou reduza a inclinação.");
            let Pt = {
                A: [a, b, 0],
                B: [-a, b, 0],
                C: [-a, -b, 0],
                D: [a, -b, 0],
                Ms: [-a, 0, 0],
                Me: [-a, 0, 0],
                Mx: [a, 0, 0],
                Mx2: [a, 0, 0],
                Ms2: [-a, 0, 0]
            };
            let q = n / 4,
                Rid = k => "R" + (k % n);
            for (let k = 0; k < n; k++) {
                let ph = k * 360 / n;
                Pt["R" + k] = [r * cos(ph) * cos(al) + dx, r * sin(ph) + dy, h + r * cos(ph) * sin(al)]
            }
            Pt.Rs2 = Pt["R" + 2 * q];
            Pt.R0b = Pt.R0;
            const fan = (Cn, k0, k1, last) => {
                let t = [];
                for (let k = k0; k < k1; k++) t.push([Cn, Rid(k), k + 1 === k1 && last ? last : Rid(k + 1)]);
                return t
            };
            let nets = [];
            const lab = {
                A: "A",
                B: "B",
                C: "C",
                D: "D"
            };
            if (pt === 1) {
                let T = [
                    ["Ms", "C", Rid(2 * q)], ...fan("C", 2 * q, 3 * q), ["C", "D", Rid(3 * q)], ...fan("D", 3 * q, 4 * q), ["D", "A", "R0"], ...fan("A", 0, q), ["A", "B", Rid(q)], ...fan("B", q, 2 * q, "Rs2"), ["B", "Me", "Rs2"]
                ];
                nets.push(buildNet(Pt, T, {
                    fold: () => "fold",
                    labels: lab
                }))
            } else {
                let T1 = [
                    ["Ms", "C", Rid(2 * q)], ...fan("C", 2 * q, 3 * q), ["C", "D", Rid(3 * q)], ...fan("D", 3 * q, 4 * q), ["D", "Mx", "R0"]
                ];
                let T2 = [
                    ["Mx2", "A", "R0b"], ...fan("A", 0, q).map(t => t.map(id => id === "R0" ? "R0b" : id)), ["A", "B", Rid(q)], ...fan("B", q, 2 * q, "Rs2"), ["B", "Ms2", "Rs2"]
                ];
                nets.push(buildNet(Pt, T1, {
                    fold: () => "fold",
                    labels: {
                        C: "C",
                        D: "D"
                    }
                }), buildNet(Pt, T2, {
                    fold: () => "fold",
                    labels: {
                        A: "A",
                        B: "B"
                    }
                }))
            }
            let area = nets.reduce((s, x) => s + x.area, 0) / 1e6;
            let lay = layoutNets(nets, Math.max(a, b) * .4 + 10);
            /* tabela de verdadeiras grandezas */
            let owner = k => {
                let o = [];
                if (k >= 0 && k <= q) o.push("A");
                if (k >= q && k <= 2 * q) o.push("B");
                if (k >= 2 * q && k <= 3 * q) o.push("C");
                if (k >= 3 * q || k === 0) o.push("D");
                return o
            };
            let tbl = [],
                G = [];
            for (let k = 0; k < n; k++) owner(k).forEach(cn => {
                let g = V3.dist(Pt[cn], Pt["R" + k]);
                G.push(g);
                tbl.push([k + 1, k * 360 / n, cn, g])
            });
            let chord = 2 * r * sin(180 / n),
                hi = h + Math.abs(r * sin(al)),
                lo = h - Math.abs(r * sin(al));
            let faces = [];
            for (let k = 0; k < n; k++) {
                let cn = owner(k)[0];
                faces.push([Pt[cn], Pt["R" + k], Pt[Rid(k + 1)]])
            } [
                ["A", "B", q],
                ["B", "C", 2 * q],
                ["C", "D", 3 * q],
                ["D", "A", 0]
            ].forEach(([u, w, k]) => faces.push([Pt[u], Pt[w], Pt[Rid(k)]]));
            return {
                results: [R("Lado alto / lado baixo da boca", mm1(hi) + " / " + mm1(lo), "mm"), R("Corda entre divisões da boca", chord), R("Arco entre divisões", 2 * P * r / n), R("Geratriz mais curta", Math.min(...G)), R("Geratriz mais longa", Math.max(...G)), R("Perímetro da boca (linha média)", 2 * P * r), R(pt === 1 ? "Chapa mínima" : "Chapa de cada meia peça", pt === 1 ? sheetTxt(lay.W, lay.H) : lay.sizes.map(s => sheetTxt(s.w, s.h)).join(" e "), "mm"), R("Área", area, "m²"), R("Massa", massa(area, e, rho), "kg")],
                g: Object.assign(geom(lay.paths, faces), {
                    labels: lay.labels
                }),
                legend: LEG_NET,
                table: {
                    heads: ["Ponto da boca", "Ângulo φ (°)", "Canto", "Verdadeira grandeza (mm)"],
                    rows: tbl
                }
            }
        }
    },

    /* REDUÇÃO RETANGULAR / TRONCO DE PIRÂMIDE — substitui: peça inteira, excêntrica e ângulo de dobra */
    {
        id: "piramide",
        name: "Redução retangular",
        cat: "Planificação",
        desc: "Tronco de pirâmide retangular, concêntrico ou excêntrico.",
        fields: [f("X", "Lado X da boca de baixo", 800, 1), f("Y", "Lado Y da boca de baixo", 600, 1), f("X2", "Lado X da boca de cima", 400, 1), f("Y2", "Lado Y da boca de cima", 300, 1), f("h", "Altura entre as bocas", 500, 1), f("dx", "Deslocamento da boca de cima em X", 0, -1e7), f("dy", "Deslocamento da boca de cima em Y", 0, -1e7), f("e", "Espessura", 3, .01), medidaSel(0), mat()],
        formula: "hx = √(h² + ((Y−Y2)/2)²)  |  hy = √(h² + ((X−X2)/2)²)  |  faces planas: trapézios exatos",
        note: "Cada face é um trapézio plano: o gabarito é exato, sem aproximação. Desenvolvido em canto vivo pela linha média; se dobrar com raio interno, desconte conforme a ferramenta. Dobre até o ângulo ENTRE AS FACES, medido com goniômetro.",
        calc(v) {
            let {
                X,
                Y,
                X2,
                Y2,
                h,
                dx,
                dy,
                e,
                m,
                rho
            } = v;
            let a = toMid(X, e, m) / 2,
                b = toMid(Y, e, m) / 2,
                a2 = toMid(X2, e, m) / 2,
                b2 = toMid(Y2, e, m) / 2;
            req(a > 0 && b > 0 && a2 > 0 && b2 > 0, "Lados devem superar a espessura.");
            let Pt = {
                b0: [-a, 0, 0],
                b1: [-a, -b, 0],
                b2: [a, -b, 0],
                b3: [a, b, 0],
                b4: [-a, b, 0],
                b5: [-a, 0, 0],
                t0: [-a2 + dx, dy, h],
                t1: [-a2 + dx, -b2 + dy, h],
                t2: [a2 + dx, -b2 + dy, h],
                t3: [a2 + dx, b2 + dy, h],
                t4: [-a2 + dx, b2 + dy, h],
                t5: [-a2 + dx, dy, h]
            };
            let T = [];
            for (let i = 0; i < 5; i++) T.push(["b" + i, "t" + i, "t" + (i + 1)], ["b" + i, "t" + (i + 1), "b" + (i + 1)]);
            let net = buildNet(Pt, T, {
                fold: e2 => {
                    let s = [e2.a, e2.b].sort().join("");
                    return ["b1t1", "b2t2", "b3t3", "b4t4"].includes(s) ? "fold" : null
                },
                labels: {}
            });
            let sz = fitSheet(net.paths, net.labels),
                A = net.area / 1e6;
            let faceN = (p, q, s) => triNormal(Pt[p], Pt[q], Pt[s]),
                Nf = [faceN("b1", "b2", "t2"), faceN("b2", "b3", "t3"), faceN("b3", "b4", "t4"), faceN("b4", "b1", "t1")];
            let dih = [0, 1, 2, 3].map(i => 180 - deg(Math.acos(Math.max(-1, Math.min(1, V3.dot(Nf[i], Nf[(i + 1) % 4]))))));
            let edgeL = ["1", "2", "3", "4"].map(i => V3.dist(Pt["b" + i], Pt["t" + i]));
            let slant = (p1, p2, q1) => {
                let u = V3.sub(Pt[p2], Pt[p1]),
                    w = V3.sub(Pt[q1], Pt[p1]);
                return V3.len(V3.cross(u, w)) / V3.len(u)
            };
            let hy0 = slant("b1", "b2", "t1"),
                hx0 = slant("b2", "b3", "t2");
            let same = Math.max(...dih) - Math.min(...dih) < .05;
            return {
                results: [R("Altura inclinada das faces X", hy0), R("Altura inclinada das faces Y", hx0), R("Aresta lateral (VG)", Math.max(...edgeL)), R("Ângulo entre faces", same ? dih[0] : dih.map(mm1).join(" / "), "°"), R("Chapa mínima", sheetTxt(sz.w, sz.h), "mm"), R("Área", A, "m²"), R("Massa", massa(A, e, rho), "kg")],
                g: geom(net.paths, connect([Pt.b1, Pt.b2, Pt.b3, Pt.b4], [Pt.t1, Pt.t2, Pt.t3, Pt.t4])),
                legend: LEG_NET,
                table: {
                    heads: ["Aresta", "Verdadeira grandeza (mm)", "Ângulo entre as faces (°)"],
                    rows: edgeL.map((L0, i) => ["Canto " + (i + 1), L0, dih[(i + 3) % 4]])
                }
            }
        }
    },

    /* TRONCO DE PIRÂMIDE REGULAR */
    {
        id: "piramide_reg",
        name: "Tronco de pirâmide regular",
        cat: "Planificação",
        desc: "Duas bocas poligonais regulares (coifa, tremonha, duto sextavado).",
        fields: [f("Db", "Diâmetro da base (canto a canto)", 600, 1), f("Dt", "Diâmetro do topo (canto a canto)", 1000, 1), f("h", "Altura vertical entre as bocas", 700, 1), f("s", "Número de lados", 6, 3, 36, "un"), f("e", "Espessura", 3, .01), medidaSel(0), mat()],
        formula: "lado = D·sen(180°/s)  |  aresta = √(h² + (Rt−Rb)²)  |  faces trapezoidais iguais",
        note: "Todas as faces e todos os vincos são iguais. Gabarito em canto vivo pela linha média; com raio de dobra, desconte conforme a ferramenta. Canto soldado ou entalhado em V fecha no canto vivo.",
        calc(v) {
            let {
                Db,
                Dt,
                h,
                s,
                e,
                m,
                rho
            } = v;
            req(Number.isInteger(s), "Número de lados deve ser inteiro.");
            let off = (e / 2) / cos(180 / s),
                adj = m === 0 ? -off : m === 2 ? off : 0,
                rb = Db / 2 + adj,
                rt = Dt / 2 + adj;
            req(rb > 0 && rt > 0, "Confira os diâmetros.");
            let Pt = {},
                T = [];
            for (let i = 0; i <= s; i++) {
                let ph = 90 + 180 / s + i * 360 / s;
                Pt["b" + i] = [rb * cos(ph), rb * sin(ph), 0];
                Pt["t" + i] = [rt * cos(ph), rt * sin(ph), h]
            }
            for (let i = 0; i < s; i++) T.push(["b" + i, "t" + i, "t" + (i + 1)], ["b" + i, "t" + (i + 1), "b" + (i + 1)]);
            let net = buildNet(Pt, T, {
                fold: e2 => {
                    let ids = [e2.a, e2.b].sort();
                    return ids[0][0] === "b" && ids[1][0] === "t" && ids[0].slice(1) === ids[1].slice(1) ? "fold" : null
                }
            });
            let sz = fitSheet(net.paths, net.labels),
                A = net.area / 1e6;
            let n1 = triNormal(Pt.b0, Pt.b1, Pt.t1),
                n2 = triNormal(Pt.b1, Pt.b2, Pt.t2),
                dih = 180 - deg(Math.acos(Math.max(-1, Math.min(1, V3.dot(n1, n2)))));
            let lb = 2 * rb * sin(180 / s),
                lt = 2 * rt * sin(180 / s),
                ed = V3.dist(Pt.b0, Pt.t0),
                ap = Math.sqrt(Math.max(0, ed * ed - ((lt - lb) / 2) ** 2));
            return {
                results: [R("Lado da base (linha média)", lb), R("Lado do topo (linha média)", lt), R("Aresta (VG)", ed), R("Altura inclinada da face", ap), R("Ângulo entre faces", dih, "°"), R("Chapa mínima", sheetTxt(sz.w, sz.h), "mm"), R("Área", A, "m²"), R("Massa", massa(A, e, rho), "kg")],
                g: geom(net.paths, connect(rows(s - 1, i => Pt["b" + i]), rows(s - 1, i => Pt["t" + i]))),
                legend: LEG_NET
            }
        }
    },

    /* HELICOIDE */
    {
        id: "helicoide",
        name: "Helicoide (rosca transportadora)",
        cat: "Planificação",
        desc: "Anel com cunha: raios, abertura e furo da aleta.",
        fields: [f("d", "Diâmetro de fora do tubo", 100, 1), f("x", "Diâmetro externo da aleta", 200, 1), f("p", "Passo (avanço por volta)", 250, 1), f("fo", "Folga no furo (no diâmetro)", 3, 0), f("e", "Espessura", 10, .01), f("nv", "Quantidade de voltas", 1, 1, 1000, "un"), mat()],
        formula: "Li = √((π(d+f))² + p²)  |  Lo = √((π·x)² + p²)  |  w = (x−d−f)/2  |  ω = (Lo−Li)/w  |  Ri = Li/ω  |  Ro = Ri + w",
        note: "ω é o que FICA do anel; a cunha que sai é 360° − ω. A aleta não é desenvolvível: o gabarito acerta as duas bordas (Li e Lo) e a área sobra um pouco, absorvida no conformado. Abra as pontas até o passo, medido no eixo, e confira as bordas.",
        calc(v) {
            let {
                d,
                x,
                p,
                fo,
                e,
                nv,
                rho
            } = v;
            req(x > d + fo, "A aleta deve ser maior que o furo.");
            req(p <= 10 * x, "Passo grande demais para o diâmetro da aleta.");
            let Li = hyp(P * (d + fo), p),
                Lo = hyp(P * x, p),
                w = (x - d - fo) / 2,
                om = (Lo - Li) / w,
                Ri = Li / om,
                Ro = Ri + w,
                omd = deg(om);
            req(omd < 359.9, "Combinação sem abertura: aumente o passo.");
            let paths = [line(arc(Ro, 0, omd).concat(arc(Ri, omd, 0)))];
            if (omd < 360) paths.push(line([
                [0, 0],
                [Ro * cos(omd), Ro * sin(omd)]
            ], false, "guide"), line([
                [0, 0],
                [Ro, 0]
            ], false, "guide"));
            let sz = fitSheet(paths, [], false),
                Aan = om / 2 * (Ro * Ro - Ri * Ri) / 1e6;
            let faces = [],
                rin = (d + fo) / 2,
                rout = x / 2;
            for (let i = 0; i < 48; i++) {
                let t0 = i * 7.5,
                    t1 = (i + 1) * 7.5,
                    z0 = p * t0 / 360,
                    z1 = p * t1 / 360;
                faces.push([
                    [rin * cos(t0), rin * sin(t0), z0],
                    [rout * cos(t0), rout * sin(t0), z0],
                    [rout * cos(t1), rout * sin(t1), z1],
                    [rin * cos(t1), rin * sin(t1), z1]
                ])
            }
            return {
                results: [R("Raio interno do anel (Ri)", Ri), R("Raio externo do anel (Ro)", Ro), R("Abertura do anel ω", omd, "°"), R("Cunha a retirar", 360 - omd, "°"), R("Largura da aleta", w), R("Borda interna Li", Li), R("Borda externa Lo", Lo), R("Furo da aleta (Ø)", d + fo), R("Chapa por volta", sheetTxt(sz.w, sz.h), "mm"), R("Massa por volta", massa(Aan, e, rho), "kg"), R("Massa total", massa(Aan, e, rho) * nv, "kg")],
                g: geom(paths, faces),
                legend: "Corte em laranja · raios da cunha tracejados"
            }
        }
    },

    /* TAMPO ESFÉRICO EM GOMOS */
    {
        id: "tampo",
        name: "Tampo esférico em gomos",
        cat: "Planificação",
        desc: "Gomo de calota/domo, com calota central opcional.",
        fields: [f("D", "Diâmetro da boca", 2000, 1), f("h", "Flecha (altura do tampo)", 500, 1), f("s", "Número de gomos", 8, 3, 96, "un"), divSel(24, [8, 12, 16, 24, 32, 48]), f("e", "Espessura", 10, .01), f("dc", "Diâmetro da calota central (0 = sem calota)", 0, 0), mat()],
        formula: "R = (D²/4 + h²)/(2h)  |  φ₀ = asen(D/2R)  |  meia largura w(φ) = π·Rm·sen φ/s  |  ρ(φ) = Rm·tg φ  |  giro = π·cos φ/s",
        note: "A esfera NÃO é desenvolvível: este é o traçado dos livros de caldeiraria (meridiano em verdadeira grandeza, cada estação no arco do paralelo). O gomo precisa ser conformado em prensa ou a quente. Mais gomos, menos sobra. Rm = R − e/2.",
        calc(v) {
            let {
                D,
                h,
                s,
                n,
                e,
                dc,
                rho
            } = v;
            req(Number.isInteger(s), "Número de gomos deve ser inteiro.");
            req(h <= D / 2 + 1e-9, "A flecha não pode passar de meio diâmetro (meia esfera).");
            let Rs = (D * D / 4 + h * h) / (2 * h),
                Rm = Rs - e / 2,
                f0 = Math.asin(Math.min(1, D / (2 * Rs))),
                fc = dc > 0 ? Math.asin(Math.min(1, dc / (2 * Rs))) : 0;
            req(fc < f0 - 1e-6, "A calota deve ser menor que a boca.");
            let u0 = Rm * fc,
                pnt = (ph, sd) => {
                    let u = Rm * ph - u0,
                        w = P * Rm * Math.sin(ph) / s;
                    if (Math.cos(ph) < 1e-6) return [sd * w, u];
                    let rho2 = Rm * Math.tan(ph),
                        g = P * Math.cos(ph) / s;
                    return [sd * rho2 * Math.sin(g), u - rho2 * (1 - Math.cos(g))]
                },
                arcAt = (ph, from, to) => {
                    let u = Rm * ph - u0;
                    if (Math.cos(ph) < 1e-6) return [
                        [from * P * Rm / s, u],
                        [to * P * Rm / s, u]
                    ];
                    let rho2 = Rm * Math.tan(ph),
                        g = P * Math.cos(ph) / s;
                    return rows(24, i => {
                        let t = g * (from + (to - from) * i / 24);
                        return [rho2 * Math.sin(t), u - rho2 + rho2 * Math.cos(t)]
                    })
                };
            let N = 60,
                st = rows(N, i => fc + (f0 - fc) * i / N);
            let left = st.map(ph => pnt(ph, -1)),
                right = st.map(ph => pnt(ph, 1)).reverse();
            let outline = left.concat(arcAt(f0, -1, 1).slice(1, -1), right);
            if (fc > 0) outline = outline.concat(arcAt(fc, 1, -1).slice(1, -1));
            let paths = [line(outline), line([
                [0, 0],
                [0, Rm * f0 - u0]
            ], false, "ref")];
            let xs = outline.map(p => p[0]),
                ys = outline.map(p => p[1]),
                W = Math.max(...xs) - Math.min(...xs),
                H = Math.max(...ys) - Math.min(...ys);
            let capA = 2 * P * Rm * Rm * (Math.cos(fc) - Math.cos(f0)) / 1e6,
                gomoA = capA / s,
                calA = dc > 0 ? P * (Rm * fc) ** 2 / 1e6 : 0;
            let faces = [];
            for (let i = 0; i < 12; i++)
                for (let k = 0; k < 2 * s; k++) {
                    let p0 = f0 * i / 12,
                        p1 = f0 * (i + 1) / 12,
                        t0 = k * 180 / s,
                        t1 = (k + 1) * 180 / s,
                        pt3 = (ph, t) => [Rs * Math.sin(ph) * cos(t), Rs * Math.sin(ph) * sin(t), Rs * Math.cos(ph) - Rs * Math.cos(f0)];
                    faces.push([pt3(p0, t0), pt3(p0, t1), pt3(p1, t1), pt3(p1, t0)])
                }
            let g0 = P * Math.cos(f0) / s,
                rho0 = Rm * Math.tan(f0);
            return {
                results: [R("Raio da esfera", Rs), R("Raio na linha média (Rm)", Rm), R("Ângulo da boca φ₀", deg(f0), "°"), R("Comprimento do gomo (meridiano)", Rm * (f0 - fc)), R("Largura do gomo na boca (corda)", W), R("Raio do arco da boca", Math.cos(f0) < 1e-6 ? "reto" : rho0, "mm"), R("Giro do arco da boca", deg(2 * g0), "°"), R("Chapa de cada gomo (cortar " + s + ")", sheetTxt(W, H), "mm"), R("Disco da calota (Ø)", dc > 0 ? 2 * Rm * fc : "—", "mm"), R("Massa total", massa(capA + calA, e, rho), "kg")],
                g: Object.assign(geom(paths, faces), {
                    labels: [
                        [0, (Rm * f0 - u0) * .5, "GOMO ×" + s]
                    ]
                }),
                legend: "Corte em laranja · eixo do gomo em azul",
                table: {
                    heads: ["Estação", "Ângulo desde o polo (°)", "Distância no meridiano (mm)", "Meia largura no arco (mm)", "Raio do arco ρ (mm)"],
                    rows: rows(n, i => {
                        let ph = fc + (f0 - fc) * i / n;
                        return [i, deg(ph), Rm * ph - u0, P * Rm * Math.sin(ph) / s, Math.cos(ph) < 1e-6 ? "reto" : Rm * Math.tan(ph)]
                    })
                }
            }
        }
    }
];

/* substitui as peças de mesmo id e acrescenta as novas, numa ordem de oficina */
(function() {
    novasPecas.forEach(t => {
        let i = tools.findIndex(x => x.id === t.id);
        if (i >= 0) tools[i] = t;
        else tools.push(t)
    });
    const ordem = ["cilindro", "corte", "cone", "cone_exc", "chapeu", "curva", "boca", "virola_furo", "quadrado", "piramide", "piramide_reg", "duto_curva", "helicoide", "tampo", "flange", "dobra", "peso", "tanque", "triangulo", "trig", "arco", "vg", "offset", "conversao", "corrosao"];
    tools.sort((a, b) => {
        let ia = ordem.indexOf(a.id),
            ib = ordem.indexOf(b.id);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
    });
})();
if (typeof module !== "undefined") module.exports = {
    tools,
    calculate
};
