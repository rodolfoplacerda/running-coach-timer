# Running Coach Timer

Aplicação web (PWA) para treinadores de corrida em grupo: cronómetro geral, treinos por intervalos, registo individual e sequencial de passagens, ritmos/velocidades em tempo real e histórico. Funciona offline e guarda tudo no próprio telemóvel.

Nada está fixo no código: percursos, pontos de passagem, distâncias e treinos são todos criados na interface.

## Estrutura

| Pasta/ficheiro | Conteúdo |
|---|---|
| `index.html`, `css/app.css` | Interface (tema escuro, otimizado para iPhone 16 Pro, uso com uma mão) |
| `js/core.js` | Cálculos: percursos, sequência de passagens, cronómetro por timestamps, treinos, ritmos, importação de texto, exportação CSV/Excel |
| `js/store.js` | Armazenamento local (localStorage + IndexedDB) e cópias de segurança |
| `js/app.js` | Ecrãs e interação |
| `sw.js`, `manifest.webmanifest`, `icons/` | Instalação como app e funcionamento offline |
| `tests/` | Testes automáticos do núcleo (abrir `tests/index.html` no servidor local) |
| `tools/dev_server.py` | Servidor local para desenvolvimento: `python tools/dev_server.py` → http://localhost:8765 |

## Instalar no iPhone

O iPhone só instala a app e ativa o modo offline se ela estiver num endereço **HTTPS**. Basta publicar esta pasta (sem `tests/` e `tools/`, opcional) num alojamento estático gratuito, por exemplo GitHub Pages, Netlify ou Cloudflare Pages.

1. Abrir o endereço HTTPS no **Safari** do iPhone.
2. Botão Partilhar → **Adicionar ao ecrã principal**.
3. Abrir a app sempre pelo ícone (a app instalada e o Safari têm armazenamento **separado**).
4. Abrir a app uma vez com rede; a partir daí funciona sem rede.

## Notas importantes no iPhone

- **Bloqueio de ecrã / mudar de app:** o cronómetro usa a hora real, por isso o tempo e o intervalo atual ficam sempre corretos ao voltar. A opção "Manter o ecrã ligado" evita o bloqueio durante a aula.
- **Som:** o iOS não toca sons de páginas web com o ecrã bloqueado ou a app em segundo plano. Com o **modo silencioso** ligado, os bips podem não tocar, a não ser que ative "Tocar mesmo em modo silencioso" nas Definições (iOS 17+).
- **Vibração:** o Safari no iPhone não permite vibração a páginas web.
- **Dados:** ficam só no telemóvel. Use *Definições → Exportar cópia de segurança* com regularidade.

## Importar um treino por texto

*Treinos → Importar texto*. Uma linha por bloco: `[N x] duração nome [+ descanso nome]`.

```
Treino: Intervalado de quinta
Aquecimento livre [manual]
3:00 Progressivo
4x 1:00 Esforço + 1:30 Recuperação
2x 2:00 Esforço + 1:30 Recuperação
8x 30s Rápido + 30s Lento
Corrida contínua de 15 minutos
```

- Durações: `1:30`, `90s`, `2 min`, `1'30"`, `15 minutos`.
- O tipo é detetado pelo nome (esforço/rápido/forte, recuperação/lento/trote, progressivo, contínuo) ou indicado entre parênteses retos: `[esforço]`, `[recuperação]`, `[progressivo]`, `[contínuo]`, `[personalizado]`.
- `[manual]` ou "livre" cria um bloco sem tempo: avança-se com o botão *Avançar*.
- Partida da série: `@ nome do ponto` no fim (ex.: `1:00 Rápido @ Estrada + 1:30 Trote`) ou `(partida: Estrada)`. Quando essa série começa, a sequência de pontos de todos os atletas recomeça nesse ponto; o trajeto até lá (ex.: trote até à marca) não conta para distância nem ritmo. O nome é procurado no percurso da aula (sem acentos; serve parte do nome se for única; `Início` = origem da volta). Pode ser alterado na aula pronta ou durante a aula em ⋯ → *Partida de cada série*.
- Depois de importar, o treino abre no editor para rever antes de guardar.

## Importar um percurso por texto

*Percursos → Importar texto*:

```
Percurso: Parque da cidade
Volta: 400 m
Ponto 1: 100
Ponto 2: 250
Ponto 3: 330
Distâncias: estimadas
```

`Distâncias: medidas` indica que os pontos foram medidos com precisão. Caso contrário, os resultados são marcados com **≈** como estimativas.

## Como funcionam os cálculos

- A distância de cada passagem é dada pela sequência: passagem *n* → ponto `n mod P` da volta `⌊n / P⌋ + 1`, com distância acumulada `volta × distância da volta + distância do ponto`.
- Ritmo e velocidade de cada segmento usam a distância configurada entre passagens consecutivas. Os valores médios usam a distância acumulada e o tempo desde a partida do atleta.
- A análise **por intervalo** reparte a distância de cada segmento pelos intervalos do treino em proporção do tempo. É uma estimativa, e é tanto melhor quanto mais próximos estiverem os pontos.
- As pausas não contam para nenhum tempo.
