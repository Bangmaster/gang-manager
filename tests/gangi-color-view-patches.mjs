// Explicit reversible visual edits only; historical view and algorithm blob checks remain intact.
export const visualPatches = {
  "GangiClassicView.js": [
    [
      "import * as L from \"./gangiClassicLogika\";",
      "import * as L from \"./gangiClassicLogika\";\nimport { activeGangSelection, orderedGangSeries } from \"./gangiColors\";\nimport { useGangColors, GangColorLegend } from \"./GangiColorControls\";"
    ],
    [
      "const KOLORY = [\"#4db8ff\", \"#ff6b6b\", \"#7bd88f\", \"#c792ea\", \"#ffa94d\", \"#f06595\", \"#63e6be\", \"#a9a9ff\"];\nconst NASZ_KOLOR = \"#ffd700\";\n\nconst PROMPT_GANG",
      "const PROMPT_GANG"
    ],
    [
      "function Wykres({ serie, wzgledne }) {",
      "function Wykres({ serie, wzgledne, selected }) {"
    ],
    [
      "{serie.map((s) => (\n        <g key={s.id}>",
      "{orderedGangSeries(serie,selected).map((s) => (\n        <g key={s.id} data-gang-series={s.id} opacity={selected===null||selected===s.id?1:0.24}>"
    ],
    [
      "strokeWidth={s.nasz ? 3.5 : 2}",
      "strokeWidth={selected===s.id?5:s.nasz?3.5:2}"
    ],
    [
      "r={s.nasz ? 4 : 3}",
      "r={selected===s.id?5:s.nasz?4:3}"
    ],
    [
      "  const lista = useMemo(() => Object.values(gangi), [gangi]);",
      "  const lista = useMemo(() => Object.values(gangi), [gangi]);\n  const colorState=useGangColors(lista,\"classic\",sezon);\n  const colors=colorState.colors;\n  const [highlight,setHighlight]=useState(null);"
    ],
    [
      "lista.map((g, i) => {",
      "lista.map((g) => {"
    ],
    [
      "g.nasz ? NASZ_KOLOR : KOLORY[i % KOLORY.length]",
      "colors.get(g.id)"
    ],
    [
      "}).sort((a, b) => (b.moc || 0) - (a.moc || 0)), [lista, odTs]);",
      "}).sort((a, b) => (b.moc || 0) - (a.moc || 0)), [lista, odTs, colors]);"
    ],
    [
      "  const nasz = wiersze.find((w) => w.g.nasz);",
      "  const selected=activeGangSelection(serie,highlight);\n  const nasz = wiersze.find((w) => w.g.nasz);"
    ],
    [
      "<Wykres serie={serie} wzgledne={wzgledne} />\n            <div style={{ display: \"flex\", gap: 10, flexWrap: \"wrap\", marginTop: 6, fontSize: 11 }}>\n              {serie.map((s) => <span key={s.id} style={{ color: s.kolor }}>● {s.nasz ? \"⭐ \" : \"\"}{s.nazwa}</span>)}\n            </div>",
      "<Wykres serie={serie} wzgledne={wzgledne} selected={selected} />\n            <GangColorLegend series={serie} selected={selected} onSelect={setHighlight} colorState={colorState} isAdmin={isAdmin}/>"
    ]
  ],
  "GangiView.js": [
    [
      "import * as L from \"./gangiLogika\";",
      "import * as L from \"./gangiLogika\";\nimport { activeGangSelection, orderedGangSeries } from \"./gangiColors\";\nimport { useGangColors, GangColorLegend } from \"./GangiColorControls\";"
    ],
    [
      "const KOLORY = [\"#4db8ff\", \"#ff6b6b\", \"#7bd88f\", \"#c792ea\", \"#ffa94d\", \"#f06595\", \"#63e6be\", \"#a9a9ff\"];\nconst NASZ_KOLOR = \"#ffd700\";\n\nconst PROMPT_GANG",
      "const PROMPT_GANG"
    ],
    [
      "function Wykres({ serie, wzgledne }) {",
      "function Wykres({ serie, wzgledne, selected }) {"
    ],
    [
      "{serie.map((s) => (\n        <g key={s.id}>",
      "{orderedGangSeries(serie,selected).map((s) => (\n        <g key={s.id} data-gang-series={s.id} opacity={selected===null||selected===s.id?1:0.24}>"
    ],
    [
      "strokeWidth={s.nasz ? 3.5 : 2}",
      "strokeWidth={selected===s.id?5:s.nasz?3.5:2}"
    ],
    [
      "r={s.nasz ? 4 : 3}",
      "r={selected===s.id?5:s.nasz?4:3}"
    ],
    [
      "  const lista = useMemo(() => Object.values(gangi), [gangi]);",
      "  const lista = useMemo(() => Object.values(gangi), [gangi]);\n  const colorState=useGangColors(lista,\"new\",sezon);\n  const colors=colorState.colors;\n  const [highlight,setHighlight]=useState(null);"
    ],
    [
      "lista.map((g, i) => {",
      "lista.map((g) => {"
    ],
    [
      "g.nasz ? NASZ_KOLOR : KOLORY[i % KOLORY.length]",
      "colors.get(g.id)"
    ],
    [
      "}).sort((a, b) => (b.moc || 0) - (a.moc || 0)), [lista, odTs]);",
      "}).sort((a, b) => (b.moc || 0) - (a.moc || 0)), [lista, odTs, colors]);"
    ],
    [
      "  const nasz = wiersze.find((w) => w.g.nasz);",
      "  const selected=activeGangSelection(serie,highlight);\n  const nasz = wiersze.find((w) => w.g.nasz);"
    ],
    [
      "<Wykres serie={serie} wzgledne={wzgledne} />\n            <div style={{ display: \"flex\", gap: 10, flexWrap: \"wrap\", marginTop: 6, fontSize: 11 }}>\n              {serie.map((s) => <span key={s.id} style={{ color: s.kolor }}>● {s.nasz ? \"⭐ \" : \"\"}{s.nazwa}</span>)}\n            </div>",
      "<Wykres serie={serie} wzgledne={wzgledne} selected={selected} />\n            <GangColorLegend series={serie} selected={selected} onSelect={setHighlight} colorState={colorState} isAdmin={isAdmin}/>"
    ]
  ]
};
