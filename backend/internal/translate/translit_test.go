package translate

import (
	"testing"
	"unicode"
)

func TestTransliterateTamil(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{"வெங்காயம் போட வேண்டாம்.", "Vengaayam poda vendaam."},
		{"இந்த கடை எப்போ ஓபன் ஆகும்?", "Indha kadai eppo open aagum?"},
		{"அம்மா", "Ammaa"},
		{"கறிவேப்பிலை", "Kariveppilai"},
		{"அவருடைய பொண்ணு", "Avarudaiya ponnu"},
		{"நான் அவரோட தம்பி கிட்ட பேசணும்.", "Naan avaroda thambi kitta pesanum."},
		{"தயவுசெஞ்சு இங்க நில்லுங்க.", "Thayavusenju inga nillunga."},
		{"நேரா போயிட்டு ரைட் பக்கம் திரும்புங்க.", "Neraa poyittu right pakkam thirumbunga."},
		{"அஞ்சு", "Anju"},
		{"ரெண்டு", "Rendu"},
		{"மூணு", "Moonu"},
		{"நாலு", "Naalu"},
		{"கூகுள் பே இல்லனா QR ஏத்துப்பீங்களா?", "Google Pay illanaa QR ethuppeengalaa?"},
		{"கணவர்", "Kanavar"},
		{"சில்லறை", "Sillarai"},
		{"மகள்", "Magal"},
		{"அவனுக்காக காத்திருங்க.", "Avanukkaaga kaathirunga."},
		{"லெஃப்ட் திரும்புங்க.", "Left thirumbunga."},
		{"மெடிக்கல் ஷாப் எங்க இருக்கு?", "Medical shop enga irukku?"},
		{"100 ரூபாய் கொடுங்க.", "100 roobai kodunga."},
		{"மற்றும் நன்றி", "Mattrum nandri"},
		{"பார்சலா கொடுங்க.", "Parcel-aa kodunga."},
		{"ஆஃபீஸ் ஃபோன் நம்பர்", "Aafees fon number"},
		{"யு-டர்ன் எடுங்க.", "U-turn edunga."},
		{"லக்ஷ்மி", "Lakshmi"},
		{"இந்த டிஷ்ல வேர்க்கடலை இருக்கா?", "Indha dish-la verkkadalai irukkaa?"},
		{"ஏர்போர்ட்டுக்கு போகுதா?", "Airport-ukku poguthaa?"},
		{"அலர்ஜி இருக்கு.", "Allergy irukku."},
		{"இது எவ்ளோ?", "Ithu evlo?"},
	}

	for _, tc := range cases {
		t.Run(tc.in, func(t *testing.T) {
			got := TransliterateTamil(tc.in)
			if got != tc.want {
				t.Fatalf("TransliterateTamil(%q) = %q, want %q", tc.in, got, tc.want)
			}
			for _, r := range got {
				if r > unicode.MaxASCII {
					t.Fatalf("non-ASCII rune %U (%q) in output %q", r, r, got)
				}
			}
		})
	}
}
