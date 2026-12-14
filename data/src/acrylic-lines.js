// Paint data for the acrylic lines: Winsor & Newton Professional Acrylic and Rembrandt Acrylic.
// Run by app/scripts/export-paints.mjs after legacy/paints.js and oil-lines.js, with the same
// pigment library (P), recipe format and partner picking.
//
// Sources, read from the makers' charts:
// - Winsor & Newton Professional Acrylic Colour composition table (winsornewton.com).
// - Royal Talens Rembrandt Acrylic Colour chart (75 colours). Two of its pigment lists are cut
//   off in the PDF's text: Naples Yellow Deep 223 reads "PW6/PBr24/PY15", taken as PY154 as in
//   the Rembrandt oil, and Cadmium Yellow Deep 210 shows none, taken as PY35 and PO20.
// Names and pigment codes are the makers'. As with the other lines, each tube's recipe and any
// new pigment's color and strength are estimates for the mixing model, so test mixes on a card.
// Whites, metallics, iridescents and pearls are left out: the study adds white itself, and the
// model cannot predict a metallic's sheen.
//
// Row: [name, family, pigments shown on the chart, recipe [[pigment, parts]...]]
// family: yellow, orange, red, pink, violet, blue, green, earth, gray
// Pigment codes on the chart like PB15:3 are modelled as their base pigment.

window.ACRYLIC_PIGMENTS = {
  PR23: { rgb: [0.32, 0.02, 0.04], s: 0.9 },
  PR233: { rgb: [0.5, 0.2, 0.19], s: 0.2 },
  PO48: { rgb: [0.4, 0.12, 0.03], s: 0.8 },
  PV29: { rgb: [0.1, 0.03, 0.05], s: 1 },
  PB16: { rgb: [0.01, 0.05, 0.07], s: 1.4 },
  PB73: { rgb: [0.03, 0.06, 0.3], s: 0.4 },
  PBk10: { rgb: [0.06, 0.06, 0.065], s: 0.6 },
};

window.ACRYLIC_LINES = {
  "wn-acrylic": [
    ["Lemon Yellow", "yellow", "PY3", [["PY3", 1]]],
    [
      "Cadmium Lemon",
      "yellow",
      "PY35",
      [
        ["PY35", 1],
        ["PY3", 0.3],
      ],
    ],
    ["Bismuth Yellow", "yellow", "PY184", [["PY184", 1]]],
    [
      "Cadmium Yellow Light",
      "yellow",
      "PY35",
      [
        ["PY35", 1],
        ["PY3", 0.15],
      ],
    ],
    ["Nickel Azo Yellow", "yellow", "PY150", [["PY150", 1]]],
    ["Azo Yellow Medium", "yellow", "PY74", [["PY74", 1]]],
    ["Cadmium Yellow Medium", "yellow", "PY35", [["PY35", 1]]],
    [
      "Cadmium Yellow Deep",
      "yellow",
      "PO20, PY35",
      [
        ["PY35", 2],
        ["PO20", 0.6],
      ],
    ],
    ["Azo Yellow Deep", "yellow", "PY65", [["PY65", 1]]],
    ["Cadmium Orange", "orange", "PO20", [["PO20", 1]]],
    ["Pyrrole Orange", "orange", "PO73", [["PO73", 1]]],
    [
      "Quinacridone Gold",
      "orange",
      "PO48, PY150",
      [
        ["PY150", 1],
        ["PO48", 0.5],
      ],
    ],
    [
      "Cadmium Red Light",
      "red",
      "PR108",
      [
        ["PR108", 1],
        ["PO20", 0.3],
      ],
    ],
    ["Pyrrole Red Light", "red", "PR255", [["PR255", 1]]],
    ["Cadmium Red Medium", "red", "PR108", [["PR108", 1]]],
    ["Naphthol Red Light", "red", "PR112", [["PR112", 1]]],
    ["Pyrrole Red", "red", "PR254", [["PR254", 1]]],
    [
      "Cadmium Red Deep",
      "red",
      "PR108",
      [
        ["PR108", 2],
        ["PR264", 0.4],
      ],
    ],
    ["Quinacridone Red", "red", "PR209", [["PR209", 1]]],
    ["Perylene Red", "red", "PR149", [["PR149", 1]]],
    ["Naphthol Red Medium", "red", "PR170", [["PR170", 1]]],
    [
      "Permanent Alizarin Crimson",
      "red",
      "PR177, PV23",
      [
        ["PR177", 1],
        ["PV23", 0.05],
      ],
    ],
    ["Perylene Maroon", "red", "PR179", [["PR179", 1]]],
    ["Permanent Rose", "pink", "PV19", [["PV19", 1]]],
    ["Quinacridone Violet", "pink", "PR122", [["PR122", 1]]],
    [
      "Quinacridone Magenta",
      "pink",
      "PV19",
      [
        ["PV19", 1],
        ["PV23", 0.08],
      ],
    ],
    ["Potter's Pink", "pink", "PR233", [["PR233", 1]]],
    ["Perylene Violet", "violet", "PV29", [["PV29", 1]]],
    ["Dioxazine Purple", "violet", "PV23", [["PV23", 1]]],
    ["Ultramarine Violet", "violet", "PV15", [["PV15", 1]]],
    ["Indanthrene Blue", "blue", "PB60", [["PB60", 1]]],
    ["Ultramarine Blue", "blue", "PB29", [["PB29", 1]]],
    ["Cobalt Blue Deep", "blue", "PB73", [["PB73", 1]]],
    ["Cobalt Blue", "blue", "PB28", [["PB28", 1]]],
    ["Phthalo Blue (Red Shade)", "blue", "PB15", [["PB15", 1]]],
    [
      "Phthalo Blue (Green Shade)",
      "blue",
      "PB15",
      [
        ["PB15", 1],
        ["PG7", 0.12],
      ],
    ],
    ["Cerulean Blue", "blue", "PB35", [["PB35", 1]]],
    [
      "Cerulean Blue Chromium",
      "blue",
      "PB36",
      [
        ["PB36", 1],
        ["PB35", 0.3],
      ],
    ],
    [
      "Cerulean Blue Hue",
      "blue",
      "PB29, PG7, PW6",
      [
        ["PW6", 3],
        ["PB29", 0.6],
        ["PG7", 0.35],
      ],
    ],
    ["Cobalt Turquoise Light", "blue", "PG50", [["PG50", 1]]],
    ["Cobalt Turquoise", "blue", "PB36", [["PB36", 1]]],
    ["Phthalo Turquoise", "blue", "PB16", [["PB16", 1]]],
    ["Phthalo Green (Yellow Shade)", "green", "PG36", [["PG36", 1]]],
    ["Phthalo Green (Blue Shade)", "green", "PG7", [["PG7", 1]]],
    [
      "Cobalt Green",
      "green",
      "PG50",
      [
        ["PG50", 1],
        ["PW6", 0.2],
      ],
    ],
    ["Cobalt Green Deep", "green", "PG26", [["PG26", 1]]],
    ["Chromium Oxide Green", "green", "PG17", [["PG17", 1]]],
    [
      "Hooker's Green",
      "green",
      "PG36, PY110",
      [
        ["PG36", 1],
        ["PY110", 0.8],
      ],
    ],
    ["Perylene Green", "green", "PBk31", [["PBk31", 1]]],
    [
      "Permanent Sap Green",
      "green",
      "PB15, PBk9, PY83",
      [
        ["PY83", 2],
        ["PB15", 0.4],
        ["PBk9", 0.15],
      ],
    ],
    [
      "Olive Green",
      "green",
      "PBk9, PY129, PY139",
      [
        ["PY129", 2],
        ["PY139", 0.5],
        ["PBk9", 0.3],
      ],
    ],
    ["Green Gold", "green", "PY129", [["PY129", 1]]],
    [
      "Naples Yellow",
      "yellow",
      "PBr24, PW6",
      [
        ["PW6", 3],
        ["PBr24", 1],
      ],
    ],
    [
      "Naples Yellow Deep",
      "yellow",
      "PBr24",
      [
        ["PBr24", 1],
        ["PY42", 0.2],
      ],
    ],
    [
      "Buff Titanium",
      "earth",
      "PBk11, PW6, PY42",
      [
        ["PW6", 6],
        ["PY42", 0.15],
        ["PBk11", 0.008],
      ],
    ],
    ["Yellow Ochre", "earth", "PY43", [["PY43", 1]]],
    ["Yellow Iron Oxide", "earth", "PY42", [["PY42", 1]]],
    [
      "Gold Ochre",
      "earth",
      "PY42",
      [
        ["PY42", 1],
        ["PR101L", 0.15],
      ],
    ],
    [
      "Raw Sienna",
      "earth",
      "PR101, PY42",
      [
        ["PY42", 2],
        ["PR101", 0.3],
      ],
    ],
    ["Burnt Sienna", "earth", "PR101", [["PR101", 1]]],
    ["Light Red", "earth", "PR102", [["PR102", 1]]],
    ["Red Iron Oxide", "earth", "PR101", [["PR101L", 1]]],
    [
      "Burnt Orange",
      "earth",
      "PR179",
      [
        ["PR179", 1],
        ["PR101T", 0.5],
      ],
    ],
    [
      "Violet Iron Oxide",
      "earth",
      "PR101",
      [
        ["PR101T", 1],
        ["PBk11", 0.2],
        ["PB29", 0.1],
      ],
    ],
    [
      "Raw Umber Light",
      "earth",
      "PBr7",
      [
        ["PBr7R", 1],
        ["PY43", 0.3],
      ],
    ],
    ["Raw Umber", "earth", "PBr7", [["PBr7R", 1]]],
    ["Burnt Umber", "earth", "PBr7", [["PBr7B", 1]]],
    [
      "Davy's Gray",
      "gray",
      "PBk19, PY42",
      [
        ["PBk19", 2],
        ["PY42", 0.2],
      ],
    ],
    ["Graphite Grey", "gray", "PBk10", [["PBk10", 1]]],
    [
      "Payne's Gray",
      "gray",
      "PB29, PBk9",
      [
        ["PBk9", 1],
        ["PB29", 0.6],
      ],
    ],
    ["Ivory Black", "gray", "PBk9", [["PBk9", 1]]],
    ["Mars Black", "gray", "PBk11", [["PBk11", 1]]],
  ],
  "rembrandt-acrylic": [
    [
      "Cadmium Yellow Lemon 207",
      "yellow",
      "PY35",
      [
        ["PY35", 1],
        ["PY3", 0.4],
      ],
    ],
    ["Azo Yellow Lemon 267", "yellow", "PY3", [["PY3", 1]]],
    [
      "Cadmium Yellow Light 208",
      "yellow",
      "PY35",
      [
        ["PY35", 1],
        ["PY3", 0.15],
      ],
    ],
    [
      "Azo Yellow Light 268",
      "yellow",
      "PY3, PY74",
      [
        ["PY3", 1],
        ["PY74", 1],
      ],
    ],
    ["Cadmium Yellow Medium 271", "yellow", "PY35", [["PY35", 1]]],
    ["Azo Yellow Medium 269", "yellow", "PY74", [["PY74", 1]]],
    [
      "Cadmium Yellow Deep 210",
      "yellow",
      "PY35, PO20",
      [
        ["PY35", 2],
        ["PO20", 1],
      ],
    ],
    [
      "Azo Yellow Deep 270",
      "yellow",
      "PY74, PO43",
      [
        ["PY74", 2],
        ["PO43", 0.4],
      ],
    ],
    ["Transparent Yellow Medium 272", "yellow", "PY128", [["PY128", 1]]],
    [
      "Nickel Titanium Yellow 274",
      "yellow",
      "PY184, PW6",
      [
        ["PW6", 3],
        ["PY184", 1],
      ],
    ],
    [
      "Naples Yellow Deep 223",
      "yellow",
      "PW6, PBr24, PY154",
      [
        ["PW6", 3],
        ["PY154", 0.8],
        ["PBr24", 1],
      ],
    ],
    [
      "Naples Yellow Red 224",
      "yellow",
      "PW6, PY42, PO43",
      [
        ["PW6", 3],
        ["PY42", 1],
        ["PO43", 0.4],
      ],
    ],
    ["Cadmium Orange 211", "orange", "PO20", [["PO20", 1]]],
    [
      "Permanent Orange 266",
      "orange",
      "PO43, PY74",
      [
        ["PO43", 2],
        ["PY74", 1],
      ],
    ],
    [
      "Cadmium Red Light 303",
      "red",
      "PR108",
      [
        ["PR108", 1],
        ["PO20", 0.3],
      ],
    ],
    [
      "Naphthol Red Light 398",
      "red",
      "PR112, PO43",
      [
        ["PR112", 1],
        ["PO43", 0.3],
      ],
    ],
    ["Cadmium Red Medium 314", "red", "PR108", [["PR108", 1]]],
    ["Naphthol Red Medium 396", "red", "PR254", [["PR254", 1]]],
    [
      "Cadmium Red Deep 306",
      "red",
      "PR108",
      [
        ["PR108", 2],
        ["PR264", 0.4],
      ],
    ],
    ["Carmine 318", "red", "PR23", [["PR23", 1]]],
    ["Transparent Red Medium 317", "red", "PR209", [["PR209", 1]]],
    ["Permanent Madder Lake 336", "red", "PR264", [["PR264", 1]]],
    ["Quinacridone Rose 366", "pink", "PV19", [["PV19", 1]]],
    [
      "Permanent Red Violet 567",
      "pink",
      "PR122, PV23",
      [
        ["PR122", 2],
        ["PV23", 0.3],
      ],
    ],
    [
      "Permanent Blue Violet 568",
      "violet",
      "PV23, PR122",
      [
        ["PV23", 1],
        ["PR122", 0.3],
      ],
    ],
    ["Ultramarine Violet 507", "violet", "PV15", [["PV15", 1]]],
    ["Ultramarine 504", "blue", "PB29", [["PB29", 1]]],
    ["Cobalt Blue 511", "blue", "PB28", [["PB28", 1]]],
    ["Phthalo Blue 570", "blue", "PB15", [["PB15", 1]]],
    [
      "Prussian Blue (Phthalo) 566",
      "blue",
      "PB15, PBk11",
      [
        ["PB15", 1],
        ["PBk11", 0.3],
      ],
    ],
    ["Cerulean Blue 534", "blue", "PB35", [["PB35", 1]]],
    [
      "Brilliant Blue 564",
      "blue",
      "PB15, PG7, PW6",
      [
        ["PW6", 2],
        ["PB15", 0.5],
        ["PG7", 0.15],
      ],
    ],
    [
      "Manganese Blue Phthalo 582",
      "blue",
      "PB15, PG7",
      [
        ["PB15", 1],
        ["PG7", 0.2],
      ],
    ],
    [
      "Phthalo Turquoise Blue 565",
      "blue",
      "PB15, PG7",
      [
        ["PB15", 1],
        ["PG7", 1],
      ],
    ],
    [
      "Turquoise Blue 522",
      "blue",
      "PB15, PG7, PW6",
      [
        ["PW6", 2],
        ["PB15", 0.6],
        ["PG7", 0.6],
      ],
    ],
    ["Phthalo Green 675", "green", "PG7", [["PG7", 1]]],
    [
      "Yellowish Green 617",
      "green",
      "PG7, PY74",
      [
        ["PY74", 3],
        ["PG7", 0.2],
      ],
    ],
    [
      "Permanent Green Light 618",
      "green",
      "PG7, PY74",
      [
        ["PY74", 2],
        ["PG7", 0.4],
      ],
    ],
    [
      "Permanent Green Medium 614",
      "green",
      "PG7, PY74",
      [
        ["PY74", 1],
        ["PG7", 0.6],
      ],
    ],
    [
      "Emerald Green 615",
      "green",
      "PG7, PY74, PW6",
      [
        ["PW6", 2],
        ["PG7", 0.6],
        ["PY74", 0.6],
      ],
    ],
    [
      "Permanent Green Deep 619",
      "green",
      "PG7, PY128",
      [
        ["PG7", 1.5],
        ["PY128", 1],
      ],
    ],
    [
      "Olive Green 620",
      "green",
      "PG7, PY110, PV19",
      [
        ["PY110", 2],
        ["PG7", 0.4],
        ["PV19", 0.25],
      ],
    ],
    [
      "Sap Green 623",
      "green",
      "PG7, PY42, PR101",
      [
        ["PY42", 2],
        ["PG7", 0.5],
        ["PR101", 0.15],
      ],
    ],
    ["Chromium Oxide Green 668", "green", "PG17", [["PG17", 1]]],
    ["Yellow Ochre Light 228", "earth", "PBr24", [["PBr24", 1]]],
    ["Yellow Ochre 227", "earth", "PY42", [["PY42", 1]]],
    [
      "Raw Sienna 234",
      "earth",
      "PY42",
      [
        ["PY42", 2],
        ["PR101T", 0.2],
      ],
    ],
    [
      "Transparent Oxide Yellow 265",
      "earth",
      "PY42",
      [
        ["PY42", 1],
        ["PBr7S", 0.3],
      ],
    ],
    [
      "Transparent Oxide Orange 273",
      "earth",
      "PY42, PR101",
      [
        ["PY42", 1],
        ["PR101T", 1],
      ],
    ],
    ["Burnt Sienna 411", "earth", "PR101", [["PR101", 1]]],
    ["Light Oxide Red 339", "earth", "PR101", [["PR101L", 1]]],
    [
      "Indian Red 347",
      "earth",
      "PR101",
      [
        ["PR101T", 1],
        ["PBk11", 0.08],
      ],
    ],
    ["Transparent Oxide Red 378", "earth", "PR101", [["PR101T", 1]]],
    [
      "Mars Violet 538",
      "earth",
      "PR101",
      [
        ["PR101T", 1],
        ["PBk11", 0.2],
        ["PB29", 0.1],
      ],
    ],
    [
      "Transparent Oxide Brown 426",
      "earth",
      "PR101, PG7",
      [
        ["PR101T", 1],
        ["PG7", 0.05],
      ],
    ],
    [
      "Raw Umber 408",
      "earth",
      "PY42, PBk11",
      [
        ["PY42", 1],
        ["PBk11", 0.45],
      ],
    ],
    [
      "Burnt Umber 409",
      "earth",
      "PR101, PBk11",
      [
        ["PR101", 1],
        ["PBk11", 0.35],
      ],
    ],
    [
      "Vandyke Brown 403",
      "earth",
      "PBk11, PR101",
      [
        ["PBk11", 1],
        ["PR101T", 0.8],
      ],
    ],
    [
      "Payne's Grey 708",
      "gray",
      "PBk11, PB15, PV19",
      [
        ["PBk11", 1],
        ["PB15", 0.15],
        ["PV19", 0.1],
      ],
    ],
    ["Ivory Black 701", "gray", "PBk9", [["PBk9", 1]]],
    ["Lamp Black 702", "gray", "PBk7", [["PBk7", 1]]],
    ["Oxide Black 735", "gray", "PBk11", [["PBk11", 1]]],
  ],
};
