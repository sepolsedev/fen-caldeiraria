# Fen Caldeiraria

**Cálculos, traçados e planificação de caldeiraria — by SEPOLSE**

App web instalável (PWA) para oficina de caldeiraria. Funciona no navegador do celular e do computador, e continua funcionando sem internet depois da primeira abertura.

## Como usar

Abra o link do app no navegador:

- **Android:** Chrome → menu → **Instalar app**
- **iPhone:** Safari → **Compartilhar** → **Adicionar à Tela de Início**
- **Windows:** Chrome ou Edge → ícone de instalar na barra de endereço

## O que o app faz

**Planificação:** cilindro/virola, cilindro com corte inclinado, cone e redução concêntrica, cone fora de centro, chapéu chinês, curva de gomos, boca de lobo (90° ou em ângulo), virola com furo para derivação, quadrado/retângulo para redondo (concêntrico, excêntrico, boca inclinada), redução retangular, tronco de pirâmide regular, curva de duto retangular, helicoide (rosca transportadora) e tampo esférico em gomos.

**Geometria e oficina:** flange e furação, dobra de chapa, massa de material, tanque cilíndrico, esquadro e trigonometria, raio/corda/flecha, verdadeira grandeza, deslocamento de tubulação, conversão de medidas e monitor de corrosão.

**Saídas:** tabela de traçagem (CSV), desenho em SVG 1:1 e DXF com camadas CORTE, DOBRA, REFERENCIA e TEXTO, impressão/PDF.

## Arquivos

| Arquivo | Função |
|---|---|
| `index.html`, `style.css`, `app.js` | Interface |
| `engine.js` | Calculadoras base |
| `geo.js` | Triangulação, chapa mínima e peças da v0.2 |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | App instalável e uso sem internet |

## Aviso

Ferramenta de apoio técnico e estudo. Confira medidas, tolerâncias e parâmetros com profissional responsável e em peça de teste antes da fabricação. Não dimensiona vasos de pressão, estruturas ou içamento.

---
© 2026 SEPOLSE Tecnologias Digitais LTDA · Versão 0.2.0
