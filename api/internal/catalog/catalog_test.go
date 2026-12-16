package catalog

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

// The repo's seed files and the app's golden search cases.
var (
	dataDir     = filepath.Join("..", "..", "..", "data")
	searchCases = filepath.Join("..", "..", "..", "app", "tests", "golden", "cases", "search.json")
)

func load(t *testing.T) *Catalog {
	t.Helper()
	c, err := Load(dataDir)
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func TestLoad(t *testing.T) {
	c := load(t)
	if len(c.Brands) != 3 || c.Brands[0] != (Brand{ID: "winsor-newton", Name: "Winsor & Newton"}) ||
		c.Brands[1].ID != "royal-talens" || c.Brands[2].ID != "gamblin" {
		t.Errorf("brands %+v", c.Brands)
	}
	if len(c.Lines) != 18 || c.Lines[0].ID != "artisan" || c.Lines[1].ID != "cobra" ||
		c.Lines[1].Brand != "royal-talens" || c.Lines[0].White != "Titanium White" ||
		c.Lines[2].ID != "gamblin" || c.Lines[3].Brand != "winsor-newton" || c.Lines[4].Medium != "oil" ||
		c.Lines[5].ID != "wn-acrylic" || c.Lines[6].Medium != "acrylic" ||
		c.Lines[7].ID != "winton" || c.Lines[8].Brand != "gamblin" || c.Lines[11].Medium != "acrylic" ||
		c.Lines[12].ID != "wn-gouache" || c.Lines[13].Medium != "gouache" || c.Lines[13].White != "White 100" ||
		c.Lines[14].ID != "wn-watercolor" || c.Lines[17].Medium != "watercolor" {
		t.Errorf("lines %+v", c.Lines)
	}
	if n := len(c.LineItems("artisan")); n != 36 {
		t.Errorf("artisan has %d paints, want 36", n)
	}
	if n := len(c.LineItems("cobra")); n != 93 {
		t.Errorf("cobra has %d paints, want 93", n)
	}
	for line, want := range map[string]int{"gamblin": 85, "wn-oil": 101, "rembrandt": 106, "wn-acrylic": 72, "rembrandt-acrylic": 62,
		"winton": 52, "gamblin-1980": 46, "van-gogh-oil": 63, "galeria": 51, "van-gogh-acrylic": 39,
		"wn-gouache": 76, "talens-gouache": 53,
		"wn-watercolor": 103, "cotman": 39, "rembrandt-watercolor": 100, "van-gogh-watercolor": 39} {
		if n := len(c.LineItems(line)); n != want {
			t.Errorf("%s has %d paints, want %d", line, n, want)
		}
	}
	if len(c.Pigments) != 119 || c.Pigments[0].Code != "PW6" {
		t.Errorf("%d pigments, first %+v", len(c.Pigments), c.Pigments[0])
	}
	first := c.Items[0]
	if first.ID != "lemon-yellow" || first.Recipe[0] != (PigmentPart{"PY3", 1}) || *first.Near != "olive-green" {
		t.Errorf("first paint %+v", first)
	}
}

func TestLoadRefusesBrokenSeeds(t *testing.T) {
	dir := t.TempDir()
	for _, f := range []string{"brands.json", "pigments.json"} {
		b, _ := os.ReadFile(filepath.Join(dataDir, f))
		_ = os.WriteFile(filepath.Join(dir, f), b, 0o600)
	}
	broken := `{"artisan":[{"id":"x","name":"X","family":"blue","code":"PB29","recipe":[["PZZ",1]]}],"cobra":[]}`
	_ = os.WriteFile(filepath.Join(dir, "paints.json"), []byte(broken), 0o600)
	if _, err := Load(dir); err == nil {
		t.Fatal("an unknown pigment was accepted")
	}
}

func TestLoadRefusesAnUnknownMedium(t *testing.T) {
	dir := t.TempDir()
	for _, f := range []string{"paints.json", "pigments.json"} {
		b, _ := os.ReadFile(filepath.Join(dataDir, f))
		_ = os.WriteFile(filepath.Join(dir, f), b, 0o600)
	}
	// The phrase lines used before v0.5.0, in place of the medium's id.
	brands := `{"artisan":{"brand":"Winsor & Newton","line":"Artisan","medium":"water-mixable oil","label":"A","white":"W"},` +
		`"cobra":{"brand":"Royal Talens","line":"Cobra","medium":"water-mixable-oil","label":"C","white":"W"}}`
	_ = os.WriteFile(filepath.Join(dir, "brands.json"), []byte(brands), 0o600)
	if _, err := Load(dir); err == nil {
		t.Fatal("an unknown medium was accepted")
	}
}

type goldenSearch struct {
	Query  string `json:"query"`
	Brand  string `json:"brand"`
	Intro  string `json:"intro"`
	Groups []struct {
		Title string `json:"title"`
		Items []struct {
			Name  string `json:"name"`
			Brand string `json:"brand"`
			Meta  string `json:"meta"`
		} `json:"items"`
	} `json:"groups"`
}

func TestSearchMatchesTheApp(t *testing.T) {
	c := load(t)
	b, err := os.ReadFile(searchCases)
	if err != nil {
		t.Fatal(err)
	}
	var cases []goldenSearch
	if err := json.Unmarshal(b, &cases); err != nil {
		t.Fatal(err)
	}
	if len(cases) < 30 {
		t.Fatalf("only %d cases", len(cases))
	}
	for _, want := range cases {
		t.Run(want.Brand+":"+want.Query, func(t *testing.T) {
			got := c.Search(want.Query, want.Brand)
			if got.Intro != want.Intro {
				t.Errorf("intro\n got %q\nwant %q", got.Intro, want.Intro)
			}
			type row struct{ Name, Brand, Meta string }
			var g, w [][]row
			var gt, wt []string
			for _, grp := range got.Groups {
				gt = append(gt, grp.Title)
				var rows []row
				for _, it := range grp.Items {
					brand := ""
					if it.ShowLine {
						brand = it.Line
					}
					rows = append(rows, row{it.Name, brand, it.Meta})
				}
				g = append(g, rows)
			}
			for _, grp := range want.Groups {
				wt = append(wt, grp.Title)
				var rows []row
				for _, it := range grp.Items {
					rows = append(rows, row{it.Name, it.Brand, it.Meta})
				}
				w = append(w, rows)
			}
			if !reflect.DeepEqual(gt, wt) {
				t.Errorf("titles\n got %q\nwant %q", gt, wt)
			}
			if !reflect.DeepEqual(g, w) {
				t.Errorf("items\n got %v\nwant %v", g, w)
			}
		})
	}
}

func TestSearchStaysInTheMedium(t *testing.T) {
	c := load(t)
	r := c.Search("phthalo", "gamblin")
	if r.Intro != "21 matches in Gamblin, W&N Artists' Oil, Rembrandt, W&N Winton, Gamblin 1980 and Van Gogh Oil." {
		t.Errorf("intro %q", r.Intro)
	}
	for _, g := range r.Groups {
		for _, it := range g.Items {
			if it.Line == "artisan" || it.Line == "cobra" {
				t.Errorf("oil search found %s in %s", it.Name, it.Line)
			}
		}
	}
	r = c.Search("PB29", "rembrandt")
	if !strings.HasPrefix(r.Intro, "Paints in Gamblin, W&N Artists' Oil, Rembrandt, W&N Winton, Gamblin 1980 and Van Gogh Oil containing PB29.") {
		t.Errorf("pigment intro %q", r.Intro)
	}
	r = c.Search("zzz", "wn-oil")
	if !strings.HasPrefix(r.Intro, "No color in Gamblin, W&N Artists' Oil, Rembrandt, W&N Winton, Gamblin 1980 or Van Gogh Oil matches") {
		t.Errorf("none intro %q", r.Intro)
	}
	r = c.Search("phthalo", "wn-acrylic")
	medium := map[string]string{}
	for _, l := range c.Lines {
		medium[l.ID] = l.Medium
	}
	for _, g := range r.Groups {
		for _, it := range g.Items {
			if medium[it.Line] != "acrylic" {
				t.Errorf("acrylic search found %s in %s", it.Name, it.Line)
			}
		}
	}
	if r.Intro != "15 matches in W&N Professional Acrylic, Rembrandt Acrylic, W&N Galeria and Van Gogh Acrylic." {
		t.Errorf("acrylic intro %q", r.Intro)
	}
}
