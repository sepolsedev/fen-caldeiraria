"use strict";
/* Fen Caldeiraria v0.3.0 — SEPOLSE
   Gabarito 1:1 em folhas A4 e orçamento rápido.
   Usa as variáveis e funções globais de app.js (result, active, values, $, esc, fmt, toast, get, put, navigate, render, byId, actions, nav, titles). */

/* ---------- impressão isolada (só o conteúdo de #printzone) ---------- */
function printZone(html, pageCss) {
    let z = $("#printzone");
    if (!z) {
        z = document.createElement("div");
        z.id = "printzone";
        document.body.appendChild(z)
    }
    let st = $("#printzone-page");
    if (!st) {
        st = document.createElement("style");
        st.id = "printzone-page";
        document.head.appendChild(st)
    }
    st.textContent = "@media print{@page{" + pageCss + "}}";
    z.innerHTML = html;
    document.documentElement.classList.add("printzone");
    const done = () => {
        document.documentElement.classList.remove("printzone");
        st.textContent = "";
        window.removeEventListener("afterprint", done)
    };
    window.addEventListener("afterprint", done);
    setTimeout(() => window.print(), 60)
}

/* ---------- GABARITO 1:1 EM A4 ---------- */
const A4 = {
    w: 210,
    h: 297,
    m: 8
};
const COR_GAB = {
    cut: ["#000", .35, ""],
    fold: ["#138a4a", .3, "4 2"],
    ref: ["#2f6f9f", .25, "3 2"],
    guide: ["#2f6f9f", .2, "2 2"]
};

function gabaritoPlan() {
    if (!result?.g?.exportable) return null;
    let paths = result.g.paths,
        all = paths.flatMap(p => p.pts);
    let x0 = Math.min(...all.map(p => p[0])),
        y0 = Math.min(...all.map(p => p[1])),
        x1 = Math.max(...all.map(p => p[0])),
        y1 = Math.max(...all.map(p => p[1]));
    let W = x1 - x0,
        H = y1 - y0;
    /* coordenadas da folha: origem no canto de cima, y para baixo */
    let tr = p => [p[0] - x0, y1 - p[1]];
    let ps = paths.map(p => ({
        type: p.type,
        close: p.close,
        pts: p.pts.map(tr)
    }));
    let labels = (result.g.labels || []).map(l => {
        let q = tr(l);
        return [q[0], q[1], l[2]]
    });
    /* pontos densos para saber quais folhas têm desenho */
    let dense = [];
    ps.forEach(p => {
        let q = p.close ? p.pts.concat([p.pts[0]]) : p.pts;
        for (let i = 1; i < q.length; i++) {
            let a = q[i - 1],
                b = q[i],
                n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
            for (let k = 0; k <= n; k++) dense.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n])
        }
    });
    const option = land => {
        let tw = (land ? A4.h : A4.w) - 2 * A4.m,
            th = (land ? A4.w : A4.h) - 2 * A4.m,
            cols = Math.max(1, Math.ceil(W / tw - 1e-9)),
            rowsN = Math.max(1, Math.ceil(H / th - 1e-9)),
            used = new Set();
        dense.forEach(p => used.add(Math.min(cols - 1, Math.floor(p[0] / tw)) + "," + Math.min(rowsN - 1, Math.floor(p[1] / th))));
        return {
            land,
            tw,
            th,
            cols,
            rows: rowsN,
            used
        }
    };
    let a = option(false),
        b = option(true),
        best = b.used.size < a.used.size ? b : a;
    return {
        ...best,
        W,
        H,
        ps,
        labels
    };
}

function svgPaths(ps, labels, txtSize) {
    let s = ps.map(p => {
        let c = COR_GAB[p.type] || COR_GAB.cut,
            pts = (p.close ? p.pts.concat([p.pts[0]]) : p.pts).map(q => q[0].toFixed(3) + "," + q[1].toFixed(3)).join(" ");
        return '<polyline points="' + pts + '" fill="none" stroke="' + c[0] + '" stroke-width="' + c[1] + '"' + (c[2] ? ' stroke-dasharray="' + c[2] + '"' : '') + ' stroke-linejoin="round"/>'
    }).join("");
    s += labels.map(l => '<circle cx="' + l[0].toFixed(2) + '" cy="' + l[1].toFixed(2) + '" r="' + (txtSize * .25).toFixed(2) + '" fill="#000"/><text x="' + (l[0] + txtSize * .5).toFixed(2) + '" y="' + (l[1] < txtSize * 1.6 ? l[1] + txtSize * 1.2 : l[1] - txtSize * .4).toFixed(2) + '" font-family="Arial" font-weight="700" font-size="' + txtSize + '" fill="#000">' + esc(l[2]) + '</text>').join("");
    return s
}

const colName = c => String.fromCharCode(65 + (c % 26)) + (c >= 26 ? Math.floor(c / 26) : "");

function gabaritoHTML(G) {
    let pw = G.land ? A4.h : A4.w,
        ph = G.land ? A4.w : A4.h,
        m = A4.m,
        tiles = [];
    for (let r = 0; r < G.rows; r++)
        for (let c = 0; c < G.cols; c++)
            if (G.used.has(c + "," + r)) tiles.push([c, r]);
    let total = tiles.length;
    /* mapa das folhas */
    let mapW = pw - 2 * m,
        mapH = ph - 2 * m - 70,
        sc = Math.min(mapW / (G.cols * G.tw), mapH / (G.rows * G.th));
    let grid = "";
    for (let r = 0; r < G.rows; r++)
        for (let c = 0; c < G.cols; c++) {
            let on = G.used.has(c + "," + r);
            grid += '<rect x="' + c * G.tw + '" y="' + r * G.th + '" width="' + G.tw + '" height="' + G.th + '" fill="' + (on ? "#fff4e8" : "#f3f3f3") + '" stroke="#999" stroke-width="' + (0.6 / sc) + '"/>' + (on ? '<text x="' + (c + .5) * G.tw + '" y="' + (r + .5) * G.th + '" text-anchor="middle" dominant-baseline="middle" font-family="Arial" font-weight="700" font-size="' + Math.min(G.tw, G.th) * .28 + '" fill="#c25a00" opacity=".55">' + colName(c) + (r + 1) + '</text>' : '')
        }
    let mapSvg = '<svg width="' + (G.cols * G.tw * sc).toFixed(2) + 'mm" height="' + (G.rows * G.th * sc).toFixed(2) + 'mm" viewBox="0 0 ' + G.cols * G.tw + ' ' + G.rows * G.th + '">' + grid + svgPaths(G.ps.map(p => ({
        ...p
    })), [], 1).replace(/stroke-width="[\d.]+"/g, 'stroke-width="' + (0.5 / sc).toFixed(2) + '"') + '</svg>';
    let pecas = active.fields.filter(f => !f.options || f.k === "m").slice(0, 6).map(f => esc(f.label) + ": " + esc(f.options ? (f.options.find(o => o[0] === Number(values[f.k])) || [, ""])[1] : values[f.k] + " " + f.unit)).join(" · ");
    let html = '<div class="a4 ' + (G.land ? "land" : "") + '"><div class="a4-in"><h1 class="gb-title">Gabarito 1:1 — ' + esc(active.name) + '</h1><p class="gb-sub">' + pecas + '</p><p class="gb-sub"><b>Tamanho do desenho:</b> ' + fmt(G.W, 1) + ' × ' + fmt(G.H, 1) + ' mm · <b>' + total + ' folha(s) A4 ' + (G.land ? "deitadas" : "em pé") + '</b> + este mapa</p>' + '<div class="gb-map">' + mapSvg + '</div>' + '<div class="gb-check"><svg width="100mm" height="9mm" viewBox="0 0 100 9"><rect x="0" y="0" width="100" height="4" fill="#000"/>' + [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map(x => '<line x1="' + x + '" y1="0" x2="' + x + '" y2="6" stroke="#000" stroke-width=".3"/>').join("") + '<text x="50" y="8.6" text-anchor="middle" font-family="Arial" font-size="3">esta barra deve medir exatamente 100 mm</text></svg></div>' + '<ol class="gb-steps"><li>Na impressão, escolha <b>Escala 100%</b> ou <b>Tamanho real</b> e desligue “Ajustar à página”.</li><li>Antes de cortar, meça a barra acima com a régua: tem de dar 100 mm.</li><li>Recorte cada folha na linha tracejada cinza e junte pela letra e número (A1, B1…), batendo as cruzes dos cantos.</li><li>Cole o gabarito na chapa e confira as medidas principais com a trena antes de riscar.</li></ol><p class="gb-foot">Fen Caldeiraria · SEPOLSE — gabarito geométrico na linha média, sem sobremetal de solda.</p></div></div>';
    tiles.forEach(([c, r], i) => {
        let vx = c * G.tw,
            vy = r * G.th,
            cross = (x, y) => '<path d="M' + (x - 5) + ' ' + y + 'h10M' + x + ' ' + (y - 5) + 'v10" stroke="#555" stroke-width=".25"/><circle cx="' + x + '" cy="' + y + '" r="2.2" fill="none" stroke="#555" stroke-width=".25"/>';
        let viz = [
            [c, r - 1, "↑"],
            [c, r + 1, "↓"],
            [c - 1, r, "←"],
            [c + 1, r, "→"]
        ].filter(([cc, rr]) => G.used.has(cc + "," + rr)).map(([cc, rr, s]) => s + " " + colName(cc) + (rr + 1)).join("   ");
        html += '<div class="a4 ' + (G.land ? "land" : "") + '"><div class="a4-in"><svg class="gb-tile" width="' + G.tw + 'mm" height="' + G.th + 'mm" viewBox="' + vx + ' ' + vy + ' ' + G.tw + ' ' + G.th + '">' + svgPaths(G.ps, G.labels, 5) + '<rect x="' + vx + '" y="' + vy + '" width="' + G.tw + '" height="' + G.th + '" fill="none" stroke="#999" stroke-width=".25" stroke-dasharray="2 2"/>' + cross(vx, vy) + cross(vx + G.tw, vy) + cross(vx, vy + G.th) + cross(vx + G.tw, vy + G.th) + '<text x="' + (vx + 6) + '" y="' + (vy + 7) + '" font-family="Arial" font-weight="700" font-size="6" fill="#c25a00">' + colName(c) + (r + 1) + '</text><text x="' + (vx + 6) + '" y="' + (vy + 11.5) + '" font-family="Arial" font-size="3" fill="#666">folha ' + (i + 1) + ' de ' + total + (viz ? ' · junta com ' + viz : '') + '</text><g transform="translate(' + (vx + 6) + ' ' + (vy + G.th - 8) + ')"><rect width="50" height="1.6" fill="#666"/><text y="5" font-family="Arial" font-size="2.6" fill="#666">50 mm</text></g></svg></div></div>'
    });
    return html
}

function abrirGabarito() {
    let G = gabaritoPlan();
    if (!G) {
        toast("Esta calculadora não tem planificação para imprimir.");
        return
    }
    let n = G.used.size,
        dlg = $("#dialog");
    dlg.innerHTML = '<h2>Gabarito 1:1 em A4</h2><p class="muted">' + esc(active.name) + '</p><div class="gb-info"><div><span>Tamanho do desenho</span><b>' + fmt(G.W, 1) + ' × ' + fmt(G.H, 1) + ' mm</b></div><div><span>Folhas A4</span><b>' + n + ' ' + (G.land ? "deitadas" : "em pé") + ' + 1 mapa</b></div></div>' + (n > 40 ? '<p class="alert" style="margin-top:12px">Peça grande: ' + n + ' folhas. Para chapas grandes, prefira exportar o DXF para a mesa de corte ou riscar pela tabela de traçagem.</p>' : '') + '<p class="note" style="margin-top:12px">Na tela de impressão, escolha <b>Escala 100% / Tamanho real</b>. Para gerar PDF, escolha “Salvar como PDF”.</p><div class="toolbar"><button type="button" class="btn ghost" data-act="close">Cancelar</button><button type="button" class="btn orange" data-act="gabaritoprint">Imprimir gabarito</button></div>';
    dlg.showModal()
}

/* ---------- ORÇAMENTO ---------- */
let budget = get("budget", []),
    binfo = get("budget-info", {
        empresa: "",
        contato: "",
        cliente: "",
        obra: "",
        validade: 15,
        maoKg: 0,
        outros: 0,
        margem: 0,
        obs: "",
        precos: {}
    });
const MATS = {
    7850: "Aço carbono",
    7900: "Aço inox",
    2700: "Alumínio",
    8960: "Cobre"
};
const brl = x => (Number(x) || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
});
const num = v => {
    let x = parseFloat(String(v).replace(",", "."));
    return Number.isFinite(x) ? x : 0
};

function materialDoResultado() {
    if (!result) return null;
    let kg = result.results.filter(r => r.unit === "kg" && typeof r.num === "number");
    let m2 = result.results.filter(r => r.unit === "m²" && typeof r.num === "number" && !/furo/i.test(r.name));
    if (!kg.length) return null;
    let k = kg.find(r => /total/i.test(r.name) && !/volta/i.test(r.name)) || kg.find(r => /total/i.test(r.name)) || kg[kg.length - 1];
    let a = m2.find(r => /líquida|total/i.test(r.name)) || m2[m2.length - 1];
    let chapa = result.results.find(r => /^Chapa/i.test(r.name));
    return {
        kg: k.num,
        m2: a ? a.num : 0,
        chapa: chapa ? chapa.num + " mm" : ""
    }
}

function resumoMedidas() {
    return active.fields.filter(f => !f.options && f.k !== "rho").slice(0, 5).map(f => f.label.replace(/\s*\(.*?\)/g, "") + " " + values[f.k] + (f.unit && !["mm", "un"].includes(f.unit) ? f.unit : "")).join(" · ")
}

function addBudget() {
    let mt = materialDoResultado();
    if (!mt) {
        toast("Esta calculadora não calcula peso de material.");
        return
    }
    let rho = Number(values.rho) || 7850,
        e = values.e !== undefined ? " · chapa " + values.e + " mm" : "";
    budget.push({
        id: Date.now().toString(36),
        tool: active.id,
        nome: active.name,
        medidas: resumoMedidas(),
        rho,
        material: (MATS[rho] || "Material") + e,
        kg: mt.kg,
        m2: mt.m2,
        chapa: mt.chapa,
        qtd: 1
    });
    if (put("budget", budget)) toast("Peça adicionada ao orçamento (" + budget.length + " item" + (budget.length > 1 ? "s" : "") + ").")
}

function calcBudget() {
    let peso = 0,
        area = 0,
        mat = 0,
        porMat = {};
    budget.forEach(it => {
        let q = num(it.qtd),
            kg = it.kg * q,
            pr = num(binfo.precos[it.rho]);
        peso += kg;
        area += it.m2 * q;
        mat += kg * pr;
        porMat[it.rho] = (porMat[it.rho] || 0) + kg
    });
    let mao = peso * num(binfo.maoKg),
        outros = num(binfo.outros),
        sub = mat + mao + outros,
        marg = sub * num(binfo.margem) / 100;
    return {
        peso,
        area,
        mat,
        mao,
        outros,
        sub,
        marg,
        total: sub + marg,
        porMat
    }
}

function budgetPage() {
    let t = calcBudget(),
        mats = [...new Set(budget.map(i => i.rho))];
    let inp = (k, label, ph = "", type = "text") => '<div class="field"><label for="bi-' + k + '">' + label + '</label><input id="bi-' + k + '" data-binfo="' + k + '" type="text" ' + (type === "number" ? 'inputmode="decimal"' : '') + ' placeholder="' + esc(ph) + '" value="' + esc(binfo[k] ?? "") + '"></div>';
    main.innerHTML = title("Orçamento rápido", "Junte as peças calculadas, informe os preços e gere o PDF.", btn("Adicionar peça", "catalog", "orange")) + (budget.length ? '<section class="card"><div class="visual-head"><h2>Peças</h2><span class="tag">' + budget.length + ' item(s)</span></div><div class="table-box"><table class="bud-table"><thead><tr><th>Peça</th><th>Material</th><th>Qtd</th><th>Peso un.</th><th>Peso total</th><th></th></tr></thead><tbody>' + budget.map(it => '<tr><td><b>' + esc(it.nome) + '</b><small>' + esc(it.medidas) + (it.chapa ? ' · chapa ' + esc(it.chapa) : '') + '</small></td><td>' + esc(it.material) + '</td><td><input class="qtd" data-qtd="' + it.id + '" type="number" inputmode="numeric" min="1" step="1" value="' + esc(it.qtd) + '"></td><td>' + fmt(it.kg, 2) + ' kg</td><td><b>' + fmt(it.kg * num(it.qtd), 2) + ' kg</b></td><td><button class="btn small ghost" data-delbud="' + it.id + '">Remover</button></td></tr>').join("") + '</tbody></table></div></section>' : '<div class="card empty">Nenhuma peça no orçamento. Abra uma calculadora (cone, quadrado para redondo, curva…) e toque em <b>Adicionar ao orçamento</b>.</div>') + '<div class="split" style="margin-top:18px"><section class="card"><h2>Preços</h2><p class="muted">Valores por quilo. Ficam salvos neste aparelho.</p><div class="fields">' + (mats.length ? mats : [7850]).map(r => '<div class="field"><label for="pr-' + r + '">' + (MATS[r] || "Material") + ' (R$/kg)</label><input id="pr-' + r + '" data-preco="' + r + '" type="text" inputmode="decimal" value="' + esc(binfo.precos[r] ?? "") + '" placeholder="0,00"></div>').join("") + inp("maoKg", "Mão de obra (R$/kg)", "0,00", "number") + inp("outros", "Outros custos (R$)", "frete, pintura…", "number") + inp("margem", "Margem / impostos (%)", "0", "number") + '</div><div class="bud-totals" id="bud-totals">' + totalsHTML(t) + '</div></section><section class="card"><h2>Dados do orçamento</h2><p class="muted">Aparecem no PDF.</p><div class="fields">' + inp("empresa", "Sua empresa", "Nome da caldeiraria") + inp("contato", "Contato da empresa", "telefone, CNPJ, cidade") + inp("cliente", "Cliente") + inp("obra", "Obra / descrição", "ex.: duto de exaustão") + inp("validade", "Validade (dias)", "15", "number") + '<div class="field wide"><label for="bi-obs">Observações</label><textarea id="bi-obs" data-binfo="obs" placeholder="prazo, forma de pagamento, o que não está incluso…">' + esc(binfo.obs || "") + '</textarea></div></div><div class="toolbar">' + btn("Gerar PDF / imprimir", "budprint", "orange") + btn("Copiar para WhatsApp", "budwhats") + btn("Limpar orçamento", "budclear") + '</div></section></div><p class="note">Peso teórico da chapa desenvolvida (sem sobras de corte, solda ou perdas). Some a perda de material da sua oficina na margem ou no preço por quilo.</p>'
}

function totalsHTML(t) {
    return [
        ["Peso total", fmt(t.peso, 2) + " kg"],
        ["Área de chapa", fmt(t.area, 2) + " m²"],
        ["Material", brl(t.mat)],
        ["Mão de obra", brl(t.mao)],
        ["Outros", brl(t.outros)],
        ["Margem / impostos", brl(t.marg)]
    ].map(([a, b]) => '<div><span>' + a + '</span><b>' + b + '</b></div>').join("") + '<div class="bud-total"><span>Total</span><b>' + brl(t.total) + '</b></div>'
}

function budgetNumber() {
    let d = new Date();
    return d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") + "-" + String(d.getHours()).padStart(2, "0") + String(d.getMinutes()).padStart(2, "0")
}

function budgetDoc() {
    let t = calcBudget(),
        d = new Date(),
        val = num(binfo.validade);
    let linhas = budget.map((it, i) => {
        let q = num(it.qtd),
            pr = num(binfo.precos[it.rho]),
            unit = it.kg * (pr + num(binfo.maoKg));
        return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(it.nome) + '</b><br><small>' + esc(it.medidas) + '</small></td><td>' + esc(it.material) + '</td><td class="r">' + q + '</td><td class="r">' + fmt(it.kg * q, 2) + ' kg</td><td class="r">' + brl(unit) + '</td><td class="r">' + brl(unit * q) + '</td></tr>'
    }).join("");
    let ajuste = t.outros + t.marg;
    return '<div class="a4 doc"><div class="a4-in"><div class="bd-head"><div><h1>' + esc(binfo.empresa || "Orçamento") + '</h1><p>' + esc(binfo.contato || "") + '</p></div><div class="bd-num"><b>ORÇAMENTO</b><span>Nº ' + budgetNumber() + '</span><span>' + d.toLocaleDateString("pt-BR") + '</span>' + (val ? '<span>Válido por ' + val + ' dias</span>' : '') + '</div></div><section class="bd-cli"><div><span>Cliente</span><b>' + esc(binfo.cliente || "—") + '</b></div><div><span>Obra / descrição</span><b>' + esc(binfo.obra || "—") + '</b></div></section><table class="bd-items"><colgroup><col style="width:7mm"><col><col style="width:30mm"><col style="width:11mm"><col style="width:21mm"><col style="width:24mm"><col style="width:26mm"></colgroup><thead><tr><th>#</th><th>Peça</th><th>Material</th><th class="r">Qtd</th><th class="r">Peso</th><th class="r">Valor un.</th><th class="r">Valor</th></tr></thead><tbody>' + linhas + '</tbody></table><div class="bd-sum"><div><span>Peso total</span><b>' + fmt(t.peso, 2) + ' kg</b></div><div><span>Material + mão de obra</span><b>' + brl(t.mat + t.mao) + '</b></div>' + (ajuste ? '<div><span>Outros custos e impostos</span><b>' + brl(ajuste) + '</b></div>' : '') + '<div class="bd-total"><span>TOTAL</span><b>' + brl(t.total) + '</b></div></div>' + (binfo.obs ? '<section class="bd-obs"><b>Observações</b><p>' + esc(binfo.obs).replace(/\n/g, "<br>") + '</p></section>' : '') + '<div class="bd-foot">Pesos teóricos calculados pela planificação das peças. Gerado com Fen Caldeiraria · SEPOLSE</div></div></div>'
}

function budgetWhats() {
    let t = calcBudget();
    let txt = "*Orçamento" + (binfo.empresa ? " — " + binfo.empresa : "") + "*\n" + (binfo.cliente ? "Cliente: " + binfo.cliente + "\n" : "") + (binfo.obra ? "Obra: " + binfo.obra + "\n" : "") + "\n" + budget.map((it, i) => (i + 1) + ". " + it.nome + " — " + num(it.qtd) + " un. — " + fmt(it.kg * num(it.qtd), 1) + " kg\n   " + it.medidas).join("\n") + "\n\nPeso total: " + fmt(t.peso, 1) + " kg\n*Total: " + brl(t.total) + "*" + (num(binfo.validade) ? "\nValidade: " + num(binfo.validade) + " dias" : "") + (binfo.obs ? "\n\n" + binfo.obs : "");
    return txt
}

/* ---------- ligação com a interface ---------- */
nav.splice(5, 0, ["budget", "＄", "Orçamento"]);
titles.budget = "Orçamento";
Object.assign(actions, {
    gabarito: abrirGabarito,
    gabaritoprint: () => {
        let G = gabaritoPlan();
        $("#dialog").close();
        if (!G) return;
        printZone(gabaritoHTML(G), "size: A4 " + (G.land ? "landscape" : "portrait") + "; margin: 0")
    },
    addbudget: addBudget,
    budget: () => navigate("budget"),
    budprint: () => {
        if (!budget.length) {
            toast("Adicione pelo menos uma peça.");
            return
        }
        printZone(budgetDoc(), "size: A4 portrait; margin: 0")
    },
    budwhats: async () => {
        if (!budget.length) {
            toast("Adicione pelo menos uma peça.");
            return
        }
        let txt = budgetWhats();
        try {
            await navigator.clipboard.writeText(txt);
            toast("Resumo copiado. Cole na conversa do WhatsApp.")
        } catch {
            window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank")
        }
    },
    budclear: () => {
        if (!confirm("Limpar todas as peças do orçamento?")) return;
        budget = [];
        put("budget", budget);
        budgetPage()
    }
});
document.addEventListener("click", e => {
    let b = e.target.closest("button");
    if (b?.dataset.delbud) {
        budget = budget.filter(i => i.id !== b.dataset.delbud);
        put("budget", budget);
        budgetPage()
    }
});
document.addEventListener("input", e => {
    let d = e.target.dataset;
    if (d.qtd !== undefined) {
        let it = budget.find(i => i.id === d.qtd);
        if (it) it.qtd = Math.max(0, Math.round(num(e.target.value)));
        put("budget", budget)
    } else if (d.preco !== undefined) {
        binfo.precos[d.preco] = e.target.value;
        put("budget-info", binfo)
    } else if (d.binfo !== undefined) {
        binfo[d.binfo] = e.target.value;
        put("budget-info", binfo)
    } else return;
    let box = $("#bud-totals");
    if (box) box.innerHTML = totalsHTML(calcBudget());
    if (d.qtd !== undefined) {
        let tr = e.target.closest("tr"),
            it = budget.find(i => i.id === d.qtd);
        if (tr && it) tr.children[4].innerHTML = "<b>" + fmt(it.kg * num(it.qtd), 2) + " kg</b>"
    }
});

/* redesenha o menu já com o item Orçamento */
render();
