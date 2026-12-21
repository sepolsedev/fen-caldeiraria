"use strict";
const P = Math.PI,
    rad = a => a * P / 180,
    deg = a => a * 180 / P,
    sin = a => Math.sin(rad(a)),
    cos = a => Math.cos(rad(a)),
    tan = a => Math.tan(rad(a)),
    hyp = Math.hypot;
const f = (k, label, val, min = 0, max = 1e7, unit = "mm") => ({
        k,
        label,
        val,
        min,
        max,
        unit
    }),
    sel = (k, label, val, options) => ({
        k,
        label,
        val,
        options
    }),
    mat = () => sel("rho", "Material", 7850, [
        [7850, "Aço carbono"],
        [7900, "Aço inox (aprox.)"],
        [2700, "Alumínio"],
        [8960, "Cobre"]
    ]),
    div = () => sel("n", "Divisões", 24, [
        [12, "12"],
        [16, "16"],
        [24, "24"],
        [36, "36"],
        [48, "48"]
    ]);
const R = (name, num, unit = "mm") => ({
        name,
        num,
        unit
    }),
    req = (ok, msg) => {
        if (!ok) throw Error(msg)
    },
    line = (pts, close = true, type = "cut") => ({
        pts,
        close,
        type
    }),
    rect = (w, h) => line([
        [0, 0],
        [w, 0],
        [w, h],
        [0, h]
    ]),
    circle = (r, x = 0, y = 0, n = 96, type = "cut") => line(Array.from({
        length: n
    }, (_, i) => [x + r * cos(i * 360 / n), y + r * sin(i * 360 / n)]), true, type),
    arc = (r, a, b, n = 120) => Array.from({
        length: n + 1
    }, (_, i) => [r * cos(a + (b - a) * i / n), r * sin(a + (b - a) * i / n)]),
    circle3 = (r, z, n = 48, tilt = 0) => Array.from({
        length: n
    }, (_, i) => {
        let a = i * 360 / n;
        return [r * cos(a) * cos(tilt), r * sin(a), z + r * cos(a) * sin(tilt)]
    }),
    connect = (a, b) => a.map((p, i) => [p, a[(i + 1) % a.length], b[(i + 1) % b.length], b[i]]),
    rows = (n, fn) => Array.from({
        length: n + 1
    }, (_, i) => fn(i)),
    geom = (paths, faces = [], exportable = true) => ({
        paths,
        faces,
        exportable
    }),
    wave = (L, ys) => line([
        [0, 0],
        [L, 0], ...ys.map((y, i) => [L * i / (ys.length - 1), y]).reverse()
    ]);
const tools = [{
        id: "cilindro",
        name: "Cilindro / virola",
        cat: "Planificação",
        desc: "Comprimento da chapa, diâmetro médio, área e massa.",
        fields: [f("D", "Diâmetro externo", 500, 1), f("e", "Espessura", 3, .01), f("h", "Altura", 1000, 1), f("g", "Abertura de junta", 0), mat()],
        formula: "Dₘ = Dₑ − e  |  L = πDₘ − abertura",
        note: "Modelo de linha média (K = 0,5). A abertura informada é descontada do perímetro nominal; não inclui sobremetal ou compensação de processo.",
        calc(v) {
            let {
                D,
                e,
                h,
                g,
                rho
            } = v;
            req(D > 2 * e, "Diâmetro deve superar duas espessuras.");
            let d = D - e,
                L = P * d - g;
            req(L > 0, "A abertura excede o perímetro.");
            let a = L * h / 1e6;
            return {
                results: [R("Comprimento da chapa", L), R("Diâmetro médio", d), R("Diâmetro interno", D - 2 * e), R("Área desenvolvida", a, "m²"), R("Massa de chapa", a * e * rho / 1000, "kg"), R("Diagonal", hyp(L, h))],
                g: geom([rect(L, h)], connect(circle3(d / 2, 0), circle3(d / 2, h))),
                dimensions: [
                    ["L", L],
                    ["H", h]
                ],
                table: {
                    heads: ["Ponto", "X (mm)", "Y (mm)"],
                    rows: [
                        [1, 0, 0],
                        [2, L, 0],
                        [3, L, h],
                        [4, 0, h]
                    ]
                }
            }
        }
    },
    {
        id: "cone",
        name: "Cone / redução concêntrica",
        cat: "Planificação",
        desc: "Setor circular, geratriz e raios de desenvolvimento.",
        fields: [f("D", "Diâmetro maior médio", 600, 1), f("d", "Diâmetro menor médio", 300, 0), f("h", "Altura axial", 400, 1), f("e", "Espessura", 3, .01), mat()],
        formula: "g = √(h² + ((D−d)/2)²)  |  R = gD/(D−d)  |  θ = 180D/R",
        note: "Informe os diâmetros da superfície média já convertidos. Modelo de casca cônica ideal, sem folgas e sem compensação de conformação.",
        calc(v) {
            let {
                D,
                d,
                h,
                e,
                rho
            } = v;
            req(D > d, "Diâmetro maior deve superar o menor.");
            let g = hyp(h, (D - d) / 2),
                R1 = g * D / (D - d),
                R2 = g * d / (D - d),
                a = 180 * D / R1,
                A = P * (D + d) / 2 * g / 1e6;
            let outline = R2 ? arc(R1, -a / 2, a / 2).concat(arc(R2, a / 2, -a / 2)) : arc(R1, -a / 2, a / 2).concat([
                [0, 0]
            ]);
            return {
                results: [R("Raio externo do setor", R1), R("Raio interno do setor", R2), R("Ângulo de abertura", a, "°"), R("Geratriz", g), R("Área lateral", A, "m²"), R("Massa estimada", A * e * rho / 1000, "kg")],
                g: geom([line(outline)], connect(circle3(D / 2, 0), circle3(d / 2, h))),
                dimensions: [
                    ["Raio maior", R1],
                    ["Raio menor", R2]
                ],
                table: {
                    heads: ["Ângulo no setor (°)", "X externo (mm)", "Y externo (mm)"],
                    rows: rows(12, i => {
                        let t = -a / 2 + a * i / 12;
                        return [t, R1 * cos(t), R1 * sin(t)]
                    })
                }
            }
        }
    },
    {
        id: "corte",
        name: "Cilindro com corte inclinado",
        cat: "Planificação",
        desc: "Geratrizes de uma boca inclinada e contorno de corte.",
        fields: [f("D", "Diâmetro de referência", 200, 1), f("h", "Altura mínima (na referência)", 50, .01), f("a", "Inclinação a partir do corte reto", 40, 0, 85, "°"), div()],
        formula: "L = πD  |  z(φ) = h + (D/2)·tan α·(1−cos φ)",
        note: "Use o diâmetro médio para chapa plana ou o externo para marcar a superfície externa de tubo pronto. Todas as alturas usam a mesma referência.",
        calc(v) {
            let {
                D,
                h,
                a,
                n
            } = v, L = P * D, A = D * tan(a), z = t => h + A / 2 * (1 - cos(t)), ys = rows(144, i => z(i * 360 / 144)), b = circle3(D / 2, 0), t = b.map((p, i) => [p[0], p[1], z(i * 360 / b.length)]);
            return {
                results: [R("Perímetro", L), R("Altura máxima", h + A), R("Diferença das pontas", A), R("Passo das divisões", L / n)],
                g: geom([wave(L, ys)], connect(b, t)),
                table: {
                    heads: ["Divisão", "Ângulo (°)", "X (mm)", "Altura (mm)"],
                    rows: rows(n, i => [i, i * 360 / n, i * L / n, z(i * 360 / n)])
                }
            }
        }
    },
    {
        id: "curva",
        name: "Curva de gomos",
        cat: "Planificação",
        desc: "Cotovelo segmentado, meia-esquadria e gabaritos.",
        fields: [f("D", "Diâmetro médio", 400, 1), f("R", "Raio ao eixo", 600, 1), f("a", "Ângulo total", 90, 1, 180, "°"), f("j", "Número de juntas angulares", 3, 1, 30, "un"), div()],
        formula: "β = α/(2j)  |  y = (R − r·cos φ)·tan β",
        note: "j = quantidade de juntas: duas pontas e j−1 gomos inteiros. Gabarito representa uma ponta; o inteiro tem altura dupla e dois contornos simétricos.",
        calc(v) {
            let {
                D,
                R: rr,
                a,
                j,
                n
            } = v;
            req(Number.isInteger(j), "Informe um número inteiro de juntas.");
            req(rr > D / 2, "Raio ao eixo deve superar o raio do tubo.");
            let b = a / (2 * j);
            req(b < 89, "Divida a curva em mais juntas.");
            let L = P * D,
                y = t => (rr - D / 2 * cos(t)) * tan(b),
                ys = rows(144, i => y(i * 2.5));
            let faces = [],
                rings = rows(j, i => {
                    let a0 = (-a / 2 + a * i / j),
                        cx = rr * cos(a0),
                        cz = rr * sin(a0);
                    return Array.from({
                        length: 36
                    }, (_, k) => {
                        let p = k * 10;
                        return [cx + D / 2 * cos(p) * cos(a0), D / 2 * sin(p), cz + D / 2 * cos(p) * sin(a0)]
                    })
                });
            for (let i = 0; i < j; i++) faces.push(...connect(rings[i], rings[i + 1]));
            return {
                results: [R("Meia-esquadria", b, "°"), R("Altura máxima da ponta", y(180)), R("Altura mínima da ponta", y(0)), R("Comprimento médio do gomo inteiro", 2 * rr * tan(b)), R("Perímetro", L), R("Gomos inteiros", j - 1, "un")],
                g: geom([wave(L, ys)], faces),
                table: {
                    heads: ["Divisão", "X (mm)", "Altura ponta (mm)", "Altura inteiro (mm)"],
                    rows: rows(n, i => [i, i * L / n, y(i * 360 / n), 2 * y(i * 360 / n)])
                }
            }
        }
    },
    {
        id: "boca",
        name: "Boca de lobo a 90°",
        cat: "Planificação",
        desc: "Interseção central de tubos e tabela de ordenadas.",
        fields: [f("D", "Diâmetro externo do tubo principal", 323.9, 1), f("d", "Diâmetro de referência da derivação", 168.3, 1), f("h", "Comprimento na ponta longa", 400, .01), div()],
        formula: "q = R − √(R² − (r·sen φ)²)  |  z = h − q",
        note: "Atenção: cálculo geométrico de interseção central perpendicular, sobre a superfície de referência informada. Não calcula chanfros, folgas ou resistência.",
        calc(v) {
            let {
                D,
                d,
                h,
                n
            } = v;
            req(d <= D, "Derivação deve ter diâmetro igual ou menor.");
            let r = d / 2,
                rr = D / 2,
                L = P * d,
                q = t => rr - Math.sqrt(Math.max(0, rr * rr - (r * sin(t)) ** 2)),
                z = t => h - q(t);
            req(z(90) > 0, "Comprimento insuficiente para o recorte.");
            let b = circle3(r, 0),
                t = b.map((p, i) => [p[0], p[1], z(i * 360 / b.length)]);
            return {
                results: [R("Perímetro da derivação", L), R("Queda máxima", q(90)), R("Ponta curta", z(90)), R("Passo", L / n)],
                g: geom([wave(L, rows(144, i => z(i * 2.5)))], connect(b, t)),
                table: {
                    heads: ["Divisão", "Ângulo (°)", "X (mm)", "Queda (mm)", "Altura (mm)"],
                    rows: rows(n, i => [i, i * 360 / n, i * L / n, q(i * 360 / n), z(i * 360 / n)])
                }
            }
        }
    },
    {
        id: "flange",
        name: "Flange e furação",
        cat: "Geometria",
        desc: "Coordenadas dos furos, círculo primitivo e distâncias.",
        fields: [f("D", "Diâmetro externo", 228.6, 1), f("di", "Diâmetro interno", 90, 0), f("pcd", "Círculo primitivo (PCD)", 190.5, 1), f("d", "Diâmetro do furo", 19, 1), f("n", "Quantidade de furos", 8, 2, 96, "un"), f("a", "Ângulo inicial (0° = topo)", 22.5, -360, 360, "°")],
        formula: "C = PCD·sen(180°/n)  |  X = R·sen θ  |  Y = R·cos θ",
        note: "Verificação apenas geométrica; distâncias de borda admissíveis, classe de pressão e resistência devem vir do projeto.",
        calc(v) {
            let {
                D,
                di,
                pcd,
                d,
                n,
                a
            } = v;
            req(Number.isInteger(n), "Quantidade de furos deve ser inteira.");
            let r = pcd / 2,
                c = pcd * sin(180 / n),
                out = (D - pcd - d) / 2,
                inn = (pcd - di - d) / 2;
            req(out > 0 && inn > 0 && c > d, "Furos interferem entre si ou com as bordas.");
            let pts = Array.from({
                length: n
            }, (_, i) => {
                let t = a + i * 360 / n;
                return [i + 1, ((t % 360) + 360) % 360, r * sin(t), r * cos(t)]
            });
            return {
                results: [R("Distância entre centros", c), R("Passo angular", 360 / n, "°"), R("Borda externa livre", out), R("Borda interna livre", inn)],
                g: geom([circle(D / 2), ...(di > 0 ? [circle(di / 2)] : []), ...pts.map(p => circle(d / 2, p[2], p[3], 48)), circle(r, 0, 0, 96, "guide")]),
                table: {
                    heads: ["Furo", "Ângulo (°)", "X (mm)", "Y (mm)"],
                    rows: pts
                }
            }
        }
    },
    {
        id: "dobra",
        name: "Dobra de chapa",
        cat: "Fabricação",
        desc: "Arco neutro, dedução e comprimento de duas abas.",
        fields: [f("A", "Aba externa A", 100, .01), f("B", "Aba externa B", 80, .01), f("e", "Espessura", 3, .01), f("r", "Raio interno", 4, 0), f("a", "Mudança de direção", 90, 1, 175, "°"), f("k", "Fator K", .44, 0, 1, "")],
        formula: "BA = α(rad)·(R + K·e)  |  SB = (R+e)·tan(α/2)  |  L = A+B−2SB+BA",
        note: "Estimativa por fator K informado. Use fator e raio obtidos por ensaio/procedimento do conjunto material e ferramenta.",
        calc(v) {
            let {
                A,
                B,
                e,
                r,
                a,
                k
            } = v, ba = rad(a) * (r + k * e), sb = (r + e) * tan(a / 2), L = A + B - 2 * sb + ba;
            req(A > sb && B > sb && L > 0, "Abas menores que o recuo geométrico.");
            return {
                results: [R("Comprimento desenvolvido", L), R("Arco da dobra", ba), R("Recuo externo", sb), R("Dedução de dobra", A + B - L), R("Centro da dobra a partir de A", A - sb + ba / 2)],
                g: geom([line([
                    [0, 0],
                    [A - sb, 0],
                    [A - sb + (r + e) * sin(a), (r + e) * (1 - cos(a))],
                    [A - sb + (r + e) * sin(a) + (B - sb) * cos(a), (r + e) * (1 - cos(a)) + (B - sb) * sin(a)]
                ], false)], [], false)
            }
        }
    },
    {
        id: "peso",
        name: "Massa de material",
        cat: "Calculadoras",
        desc: "Chapas, tubos e barras por dimensão e material.",
        fields: [sel("t", "Formato", 0, [
            [0, "Chapa"],
            [1, "Tubo circular"],
            [2, "Barra redonda"],
            [3, "Barra quadrada"]
        ]), mat(), f("L", "Comprimento", 3000, 1), f("W", "Largura / diâmetro / lado", 1500, 1), f("e", "Espessura (chapa ou tubo)", 6, .01)],
        formula: "massa = volume × densidade",
        note: "Massa teórica, sem tolerâncias de fabricação ou acessórios; não é cálculo de capacidade de içamento.",
        calc(v) {
            let {
                t,
                rho,
                L,
                W,
                e
            } = v;
            req(t !== 1 || W > 2 * e, "Parede muito grande para o tubo.");
            let A = [W * e, P / 4 * (W ** 2 - (W - 2 * e) ** 2), P * W ** 2 / 4, W ** 2][t],
                V = A * L,
                m = V * rho / 1e9;
            return {
                results: [R("Massa total", m, "kg"), R("Massa por metro", m * 1000 / L, "kg/m"), R("Área da seção", A, "mm²"), R("Volume de material", V / 1e6, "L")],
                g: geom(t === 1 ? [circle(W / 2), circle(W / 2 - e)] : t === 2 ? [circle(W / 2)] : [rect(W, t === 0 ? e : W)], [], false)
            }
        }
    },
    {
        id: "tanque",
        name: "Tanque cilíndrico",
        cat: "Calculadoras",
        desc: "Volume geométrico, nível, área e massa teórica.",
        fields: [f("D", "Diâmetro externo", 2000, 1), f("e", "Espessura do costado", 6, .01), f("H", "Altura interna útil", 3000, 1), f("h", "Nível de líquido", 1500, 0), f("et", "Espessura dos fundos", 6, .01), sel("n", "Fundos planos", 2, [
            [0, "Sem fundos"],
            [1, "Um fundo"],
            [2, "Fundo e tampa"]
        ]), mat()],
        formula: "V = π(D−2e)²·h/4  |  A costado = π(D−e)H",
        note: "Geometria ideal sem bocais ou acessórios. Altura útil informada é interna; massa aproxima a altura do costado por essa medida. Não dimensiona pressão, vácuo ou resistência.",
        calc(v) {
            let {
                D,
                e,
                H,
                h,
                et,
                n,
                rho
            } = v;
            req(D > 2 * e && h <= H, "Confira diâmetro e nível (não pode superar a altura).");
            let di = D - 2 * e,
                A = P * (D - e) * H / 1e6,
                B = P * D * D / 4 / 1e6,
                V = P * di * di / 4 * H / 1e6;
            return {
                results: [R("Capacidade geométrica", V, "L"), R("Volume preenchido", V * h / H, "L"), R("Preenchimento", 100 * h / H, "%"), R("Área de chapa", A + n * B, "m²"), R("Massa estimada", rho * (A * e + n * B * et) / 1000, "kg"), R("Desenvolvimento do costado", P * (D - e))],
                g: geom([rect(D, H), line([
                    [0, h],
                    [D, h]
                ], false, "guide")], connect(circle3(D / 2, 0), circle3(D / 2, H)), false)
            }
        }
    },
    {
        id: "triangulo",
        name: "Esquadro e trigonometria",
        cat: "Geometria",
        desc: "Diagonal, ângulos e comparação entre diagonais.",
        fields: [f("a", "Cateto horizontal", 300, 1), f("b", "Cateto vertical", 400, 1), f("d1", "Diagonal medida 1 (0 = ignorar)", 500, 0), f("d2", "Diagonal medida 2 (0 = ignorar)", 500, 0)],
        formula: "c = √(a²+b²)  |  θ = atan(b/a)",
        note: "Diagonais semelhantes são apenas uma conferência; verifique também lados, paralelismo e ângulos.",
        calc(v) {
            let {
                a,
                b,
                d1,
                d2
            } = v, c = hyp(a, b), t = deg(Math.atan2(b, a));
            return {
                results: [R("Diagonal teórica", c), R("Ângulo de inclinação", t, "°"), R("Ângulo complementar", 90 - t, "°"), R("Inclinação", b / a * 100, "%"), ...(d1 > 0 && d2 > 0 ? [R("Diferença entre diagonais", Math.abs(d1 - d2)), R("Desvio D1", d1 - c), R("Desvio D2", d2 - c)] : [])],
                g: geom([line([
                    [0, 0],
                    [a, 0],
                    [a, b]
                ])], [], false)
            }
        }
    },
    {
        id: "trig",
        name: "Triângulo por ângulo",
        cat: "Geometria",
        desc: "Seno, cosseno, tangente e lados desconhecidos.",
        fields: [f("a", "Ângulo agudo", 30, .01, 89.99, "°"), sel("t", "Lado conhecido", 0, [
            [0, "Hipotenusa"],
            [1, "Cateto oposto"],
            [2, "Cateto adjacente"]
        ]), f("v", "Medida conhecida", 100, .01)],
        formula: "sen θ = CO/H  |  cos θ = CA/H  |  tan θ = CO/CA",
        note: "Triângulo retângulo ideal. Selecione o lado conhecido.",
        calc(v) {
            let {
                a,
                t,
                v: x
            } = v, H = t === 0 ? x : t === 1 ? x / sin(a) : x / cos(a), o = H * sin(a), d = H * cos(a);
            return {
                results: [R("Hipotenusa", H), R("Cateto oposto", o), R("Cateto adjacente", d), R("Ângulo complementar", 90 - a, "°"), R("Seno", sin(a), ""), R("Cosseno", cos(a), ""), R("Tangente", tan(a), "")],
                g: geom([line([
                    [0, 0],
                    [d, 0],
                    [d, o]
                ])], [], false)
            }
        }
    },
    {
        id: "conversao",
        name: "Conversão de medidas",
        cat: "Calculadoras",
        desc: "Milímetros, polegadas e frações de oficina.",
        fields: [f("mm", "Milímetros", 19.05, 0), f("pol", "Polegada decimal", .75, 0, 1e7, "in"), sel("n", "Precisão fracionária", 64, [
            [16, "1/16"],
            [32, "1/32"],
            [64, "1/64"],
            [128, "1/128"]
        ])],
        formula: "1 in = 25,4 mm",
        note: "A fração tem arredondamento para a precisão escolhida.",
        calc(v) {
            let {
                mm,
                pol,
                n
            } = v, x = Math.round(mm / 25.4 * n), w = Math.floor(x / n), r = x % n, gcd = (a, b) => b ? gcd(b, a % b) : a, g = gcd(r, n), frac = r ? (w ? w + " " : "") + r / g + "/" + n / g : String(w);
            return {
                results: [R("Polegadas decimais", mm / 25.4, "in"), R("Fração aproximada", frac, "in"), R("Polegadas para mm", pol * 25.4), R("Erro de arredondamento", x / n * 25.4 - mm)]
            }
        }
    },
    {
        id: "arco",
        name: "Raio, corda e flecha",
        cat: "Geometria",
        desc: "Determine um arco circular a partir da corda e da altura.",
        fields: [f("c", "Corda", 300, .01), f("s", "Flecha", 50, .01)],
        formula: "R = c²/(8s) + s/2  |  α = 4·atan(2s/c)",
        note: "Flecha medida perpendicularmente da metade da corda ao arco.",
        calc(v) {
            let {
                c,
                s
            } = v, r = c * c / (8 * s) + s / 2, a = 4 * deg(Math.atan2(2 * s, c));
            return {
                results: [R("Raio", r), R("Ângulo central", a, "°"), R("Comprimento do arco", rad(a) * r)],
                g: geom([line(arc(r, 90 - a / 2, 90 + a / 2).map(p => [p[0], p[1] - r + s]), false), line([
                    [-c / 2, 0],
                    [c / 2, 0]
                ], false, "guide"), line([
                    [0, 0],
                    [0, s]
                ], false, "guide")], [], false)
            }
        }
    },
    {
        id: "vg",
        name: "Verdadeira grandeza",
        cat: "Geometria",
        desc: "Distância espacial entre dois pontos e inclinação.",
        fields: [f("x", "Deslocamento X", 60, -1e7), f("y", "Deslocamento Y", 40, -1e7), f("z", "Deslocamento Z", 80, -1e7)],
        formula: "VG = √(ΔX² + ΔY² + ΔZ²)",
        note: "As componentes devem usar o mesmo sistema de coordenadas.",
        calc(v) {
            let {
                x,
                y,
                z
            } = v, xy = hyp(x, y), g = hyp(x, y, z);
            req(g > 0, "Informe pelo menos uma componente diferente de zero.");
            return {
                results: [R("Distância espacial", g), R("Projeção horizontal", xy), R("Inclinação", deg(Math.atan2(z, xy)), "°"), R("Azimute", ((deg(Math.atan2(y, x)) % 360) + 360) % 360, "°")],
                g: geom([line([
                    [0, 0],
                    [xy, 0],
                    [xy, z]
                ], true)], [], false)
            }
        }
    },
    {
        id: "offset",
        name: "Deslocamento de tubulação",
        cat: "Geometria",
        desc: "Comprimento entre eixos e avanço para dois cotovelos.",
        fields: [f("x", "Deslocamento lateral", 300, -1e7), f("y", "Deslocamento vertical", 200, -1e7), f("a", "Ângulo de desvio", 45, 1, 89, "°")],
        formula: "O = √(x²+y²)  |  L = O/sen α  |  Avanço = O/tan α",
        note: "Comprimento teórico entre pontos de interseção dos eixos, sem descontos de conexões.",
        calc(v) {
            let {
                x,
                y,
                a
            } = v, o = hyp(x, y);
            req(o > 0, "Deslocamento deve ser diferente de zero.");
            let z = o / tan(a),
                L = o / sin(a);
            return {
                results: [R("Distância inclinada", L), R("Deslocamento resultante", o), R("Avanço longitudinal", z), R("Rotação do plano", deg(Math.atan2(y, x)), "°")],
                g: geom([line([
                    [-z * .2, 0],
                    [0, 0],
                    [z, o],
                    [z * 1.2, o]
                ], false), line([
                    [0, 0],
                    [z, 0],
                    [z, o]
                ], false, "guide")], [], false)
            }
        }
    },
    {
        id: "piramide",
        name: "Tronco de pirâmide",
        cat: "Planificação",
        desc: "Quatro faces trapezoidais e desenvolvimento de uma face.",
        fields: [f("A", "Base maior: lado X médio", 500, 1), f("B", "Base maior: lado Y médio", 400, 1), f("a", "Base menor: lado X médio", 250, 1), f("b", "Base menor: lado Y médio", 200, 1), f("h", "Altura axial", 450, 1)],
        formula: "gX = √(h²+((B−b)/2)²)  |  gY = √(h²+((A−a)/2)²)",
        note: "Bases retangulares concêntricas e paralelas. Faces separadas, sem abas ou folgas. Exportação corresponde às duas faces distintas (duas de cada).",
        calc(v) {
            let {
                A,
                B,
                a,
                b,
                h
            } = v;
            req(A >= a && B >= b, "Bases menores não podem exceder as maiores.");
            let g1 = hyp(h, (B - b) / 2),
                g2 = hyp(h, (A - a) / 2),
                v1 = line([
                    [0, 0],
                    [A, 0],
                    [(A + a) / 2, g1],
                    [(A - a) / 2, g1]
                ]),
                x = A + 50,
                v2 = line([
                    [x, 0],
                    [x + B, 0],
                    [x + (B + b) / 2, g2],
                    [x + (B - b) / 2, g2]
                ]),
                ring = (x, y, z) => [
                    [-x / 2, -y / 2, z],
                    [x / 2, -y / 2, z],
                    [x / 2, y / 2, z],
                    [-x / 2, y / 2, z]
                ];
            return {
                results: [R("Geratriz das faces X", g1), R("Geratriz das faces Y", g2), R("Aresta lateral", hyp(h, (A - a) / 2, (B - b) / 2)), R("Área lateral total", ((A + a) * g1 + (B + b) * g2) / 1e6, "m²")],
                g: geom([v1, v2], connect(ring(A, B, 0), ring(a, b, h)))
            }
        }
    },
    {
        id: "quadrado",
        name: "Quadrado para redondo",
        cat: "Planificação",
        desc: "Boca reta ou inclinada, triangulação por cantos.",
        fields: [f("S", "Lado médio da base", 60, 1), f("D", "Diâmetro médio da boca", 40, 1), f("h", "Altura ao centro", 80, 1), f("a", "Inclinação da boca", 30, -60, 60, "°"), div()],
        formula: "P(φ) = (r cos φ cos α, r sen φ, h+r cos φ sen α)  |  VG = distância 3D",
        note: "Modelo discretizado por facetas. O gráfico 2D representa quatro leques de canto separados (sem as quatro faces de ligação); não é um molde de corte completo. As VG são referências para estudo.",
        calc(v) {
            let {
                S,
                D,
                h,
                a,
                n
            } = v, r = D / 2;
            req(h > Math.abs(r * sin(a)), "Boca cruza o plano da base.");
            let ring = circle3(r, h, n, a),
                corners = [
                    [S / 2, S / 2, 0],
                    [-S / 2, S / 2, 0],
                    [-S / 2, -S / 2, 0],
                    [S / 2, -S / 2, 0]
                ],
                q = n / 4;
            req(Number.isInteger(q), "Selecione divisões múltiplas de 4.");
            let faces = [],
                paths = [],
                tbl = [],
                x = 0;
            for (let k = 0; k < 4; k++) {
                let C = corners[k],
                    radii = [],
                    angles = [0];
                for (let j = 0; j <= q; j++) {
                    let p = ring[(k * q + j) % n],
                        g = hyp(...p.map((v, i) => v - C[i]));
                    radii.push(g);
                    tbl.push([k + 1, (k * q + j) * 360 / n, g]);
                    if (j) {
                        let p0 = ring[(k * q + j - 1) % n],
                            c = hyp(...p.map((v, i) => v - p0[i])),
                            g0 = radii[j - 1];
                        angles.push(angles[j - 1] + Math.acos(Math.min(1, Math.max(-1, (g0 * g0 + g * g - c * c) / (2 * g0 * g)))));
                        faces.push([C, p0, p]);
                    }
                }
                let pts = radii.map((g, i) => [x + g * Math.cos(angles[i]), g * Math.sin(angles[i])]);
                paths.push(line([
                    [x, 0], ...pts
                ]));
                pts.slice(1, -1).forEach(p => paths.push(line([
                    [x, 0], p
                ], false, "guide")));
                x += Math.max(...radii) + S * .2;
                faces.push([C, corners[(k + 1) % 4], ring[((k + 1) * q) % n]]);
            }
            return {
                results: [R("Altura máxima", h + Math.abs(r * sin(a))), R("Altura mínima", h - Math.abs(r * sin(a))), R("Corda de cada divisão", D * sin(180 / n)), R("Geratriz mínima", Math.min(...tbl.map(a => a[2]))), R("Geratriz máxima", Math.max(...tbl.map(a => a[2])))],
                g: geom(paths, faces, false),
                table: {
                    heads: ["Canto", "Ângulo (°)", "VG (mm)"],
                    rows: tbl
                }
            }
        }
    },
    {
        id: "corrosao",
        name: "Monitor de corrosão",
        cat: "Manutenção",
        desc: "Perda média de espessura entre duas inspeções.",
        fields: [f("t0", "Espessura anterior", 10, .01), f("t1", "Espessura atual", 9.1, .01), f("anos", "Intervalo", 3, .001, 100, "anos"), f("min", "Espessura mínima do projeto (0 = não informada)", 0, 0)],
        formula: "taxa média = (t anterior − t atual)/intervalo",
        note: "Tendência linear meramente observacional, não indica vida útil segura nem autoriza operação. Limite mínimo deve ser definido por profissional responsável.",
        calc(v) {
            let {
                t0,
                t1,
                anos,
                min
            } = v, perda = t0 - t1, tx = perda / anos;
            return {
                results: [R("Variação de espessura", perda), R("Taxa média de perda", tx, "mm/ano"), R("Perda percentual", perda / t0 * 100, "%"), ...(min > 0 ? [R("Distância até limite informado", t1 - min)] : [])],
                g: geom([line([
                    [0, t0],
                    [anos, t1]
                ], false), ...(min > 0 ? [line([
                    [0, min],
                    [anos, min]
                ], false, "guide")] : [])], [], false)
            }
        }
    }
];
const byId = id => tools.find(t => t.id === id);

function calculate(id, values) {
    let tool = byId(id);
    req(tool, "Ferramenta desconhecida");
    let v = {};
    for (let field of tool.fields) {
        let x = values[field.k];
        req(x !== undefined && x !== "" && Number.isFinite(Number(x)), "Preencha " + field.label + ".");
        x = Number(x);
        req(field.options ? field.options.some(o => o[0] === x) : x >= field.min && x <= field.max, "Valor fora do intervalo para " + field.label + ".");
        v[field.k] = x;
    }
    let out = tool.calc(v);
    req(out.results.every(x => typeof x.num === "string" || Number.isFinite(x.num)), "O resultado não é finito.");
    return out;
}
if (typeof module !== "undefined") module.exports = {
    tools,
    calculate
};