package translate

import (
	"strings"
	"unicode"
	"unicode/utf8"
)

var tamilLoanwords = map[string]string{
	"ரைட்":       "right",
	"லெஃப்ட்":    "left",
	"ஓபன்":       "open",
	"க்ளோஸ்":     "close",
	"மெடிக்கல்":  "medical",
	"ஷாப்":       "shop",
	"பஸ்":        "bus",
	"போலீஸ்":     "police",
	"டாக்டர்":    "doctor",
	"டிக்கெட்":   "ticket",
	"ஸ்டாப்":     "stop",
	"ஸ்டேஷன்":    "station",
	"சிக்னல்":    "signal",
	"சிக்னல்ல":   "signalla",
	"வாட்டர்":    "water",
	"பாட்டில்":   "bottle",
	"டிஸ்கவுண்ட்": "discount",
	"பில்":       "bill",
	"பார்சல்":    "parcel",
	"பார்சலா":    "parcel-aa",
	"பார்மசி":    "pharmacy",
	"ஃபார்மசி":   "pharmacy",
	"மெட்ரோ":     "metro",
	"ஆட்டோ":      "auto",
	"ரயில்":      "rail",
	"கூகுள்":     "Google",
	"கூகிள்":     "Google",
	"ஆம்புலன்ஸ்": "ambulance",
	"ஹாஸ்பிடல்":  "hospital",
	"போன்":       "phone",
	"நம்பர்":     "number",
	"ஹோட்டல்":    "hotel",
	"பேக்":       "pack",
	"யு-டர்ன்":   "U-turn",
	"யூ-டர்ன்":   "U-turn",
	"ரூபாய்":     "roobai",
	"ரூ":         "rooba",
	"ரேட்":       "rate",
	"சின்ன":      "chinna",
	"எவ்ளோ":      "evlo",
	"டிஷ்":       "dish",
	"டிஷ்ல":      "dish-la",
	"ஏர்போர்ட்":  "airport",
	"ஏர்போர்ட்டுக்கு": "airport-ukku",
	"அலர்ஜி":     "allergy",
}

var tamilIndependentVowels = map[rune]string{
	'அ': "a",
	'ஆ': "aa",
	'இ': "i",
	'ஈ': "ee",
	'உ': "u",
	'ஊ': "oo",
	'எ': "e",
	'ஏ': "e",
	'ஐ': "ai",
	'ஒ': "o",
	'ஓ': "o",
	'ஔ': "au",
}

var tamilVowelSigns = map[rune]string{
	'ா': "aa",
	'ி': "i",
	'ீ': "ee",
	'ு': "u",
	'ூ': "oo",
	'ெ': "e",
	'ே': "e",
	'ை': "ai",
	'ொ': "o",
	'ோ': "o",
	'ௌ': "au",
}

const tamilPulli = '்'
const tamilAytham = 'ஃ'

func isTamilConsonant(r rune) bool {
	switch r {
	case 'க', 'ங', 'ச', 'ஞ', 'ட', 'ண', 'த', 'ந', 'ன', 'ப', 'ம',
		'ய', 'ர', 'ற', 'ல', 'ள', 'ழ', 'வ', 'ஜ', 'ஷ', 'ஸ', 'ஹ':
		return true
	}
	return false
}

// TransliterateTamil deterministically converts Tamil script into plain-ASCII spoken Tamil.
func TransliterateTamil(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return ""
	}

	var out strings.Builder
	prevLoan := ""
	i := 0
	for i < len(s) {
		r, size := utf8.DecodeRuneInString(s[i:])
		if unicode.IsSpace(r) {
			out.WriteByte(' ')
			i += size
			continue
		}
		j := i
		for j < len(s) {
			nr, ns := utf8.DecodeRuneInString(s[j:])
			if unicode.IsSpace(nr) {
				break
			}
			j += ns
		}
		tok := s[i:j]
		converted, loan := transliterateToken(tok, prevLoan)
		out.WriteString(converted)
		if loan != "" {
			prevLoan = loan
		} else if core, _, _ := splitSurroundingPunct(tok); core != "" {
			prevLoan = ""
		}
		i = j
	}

	res := toPlainASCII(strings.TrimSpace(out.String()))
	return capitalizeFirstASCII(res)
}

func transliterateToken(tok, prevLoan string) (string, string) {
	core, lead, trail := splitSurroundingPunct(tok)
	if core == "" {
		return tok, ""
	}
	if !containsTamilScript(core) {
		return tok, ""
	}
	if mapped, ok := tamilLoanwords[core]; ok {
		return lead + mapped + trail, mapped
	}
	if core == "பே" && prevLoan == "Google" {
		return lead + "Pay" + trail, "Pay"
	}
	return lead + transliterateTamilWord(core) + trail, ""
}

func splitSurroundingPunct(tok string) (core, lead, trail string) {
	start := 0
	for start < len(tok) {
		r, size := utf8.DecodeRuneInString(tok[start:])
		if unicode.IsLetter(r) || unicode.IsDigit(r) || unicode.IsMark(r) {
			break
		}
		start += size
	}
	end := len(tok)
	for end > start {
		r, size := utf8.DecodeLastRuneInString(tok[:end])
		if unicode.IsLetter(r) || unicode.IsDigit(r) || unicode.IsMark(r) {
			break
		}
		end -= size
	}
	return tok[start:end], tok[:start], tok[end:]
}

func transliterateTamilWord(word string) string {
	runes := []rune(word)
	var out strings.Builder

	prevBase := rune(0)
	prevHasPulli := false
	wordPos := 0

	for i := 0; i < len(runes); {
		r := runes[i]

		// Aytham + ப -> f (e.g., ஃபோன், ஆஃபீஸ்).
		if r == tamilAytham {
			if i+1 < len(runes) && runes[i+1] == 'ப' {
				out.WriteByte('f')
				i += 2
				if i < len(runes) {
					if vs, ok := tamilVowelSigns[runes[i]]; ok {
						out.WriteString(vs)
						prevBase = 'ப'
						prevHasPulli = false
						i++
						wordPos++
						continue
					}
					if runes[i] == tamilPulli {
						prevBase = 'ப'
						prevHasPulli = true
						i++
						wordPos++
						continue
					}
				}
				out.WriteByte('a')
				prevBase = 'ப'
				prevHasPulli = false
				wordPos++
				continue
			}
			i++
			continue
		}

		// க்ஷ conjunct -> ksh.
		if r == 'க' && i+2 < len(runes) && runes[i+1] == tamilPulli && runes[i+2] == 'ஷ' {
			out.WriteString("ksh")
			i += 3
			if i < len(runes) {
				if vs, ok := tamilVowelSigns[runes[i]]; ok {
					out.WriteString(vs)
					i++
				} else if runes[i] == tamilPulli {
					prevBase = 'ஷ'
					prevHasPulli = true
					i++
					wordPos++
					continue
				} else {
					out.WriteByte('a')
				}
			} else {
				out.WriteByte('a')
			}
			prevBase = 'ஷ'
			prevHasPulli = false
			wordPos++
			continue
		}

		if v, ok := tamilIndependentVowels[r]; ok {
			out.WriteString(v)
			prevBase = r
			prevHasPulli = false
			i++
			wordPos++
			continue
		}

		if isTamilConsonant(r) {
			hasPulli := i+1 < len(runes) && runes[i+1] == tamilPulli
			nextBase := rune(0)
			if hasPulli && i+2 < len(runes) {
				nextBase = runes[i+2]
			}
			cons := mapTamilConsonant(r, prevBase, prevHasPulli, nextBase, hasPulli, wordPos)
			out.WriteString(cons)

			if hasPulli {
				prevBase = r
				prevHasPulli = true
				i += 2
				wordPos++
				continue
			}
			if i+1 < len(runes) {
				if vs, ok := tamilVowelSigns[runes[i+1]]; ok {
					out.WriteString(vs)
					prevBase = r
					prevHasPulli = false
					i += 2
					wordPos++
					continue
				}
			}
			out.WriteByte('a')
			prevBase = r
			prevHasPulli = false
			i++
			wordPos++
			continue
		}

		if vs, ok := tamilVowelSigns[r]; ok {
			out.WriteString(vs)
			prevHasPulli = false
			i++
			continue
		}
		if r == tamilPulli {
			prevHasPulli = true
			i++
			continue
		}

		// Non-Tamil rune inside a mixed token (e.g., hyphen, digit, ASCII letter).
		out.WriteRune(r)
		prevBase = 0
		prevHasPulli = false
		wordPos = 0
		i++
	}

	return out.String()
}

func mapTamilConsonant(r, prevBase rune, prevHasPulli bool, nextBase rune, hasPulli bool, wordPos int) string {
	switch r {
	case 'க':
		if prevHasPulli && prevBase == 'ங' {
			return "g"
		}
		if wordPos == 0 || prevHasPulli || (hasPulli && nextBase == 'க') {
			return "k"
		}
		return "g"
	case 'ங':
		if hasPulli && nextBase == 'க' {
			return "n"
		}
		return "ng"
	case 'ச':
		if prevHasPulli && prevBase == 'ஞ' {
			return "j"
		}
		if hasPulli && nextBase == 'ச' {
			return ""
		}
		if prevHasPulli && prevBase == 'ச' {
			return "ch"
		}
		return "s"
	case 'ஞ':
		if hasPulli && nextBase == 'ச' {
			return "n"
		}
		return "ny"
	case 'ட':
		if prevHasPulli && prevBase == 'ட' {
			return "t"
		}
		if hasPulli && nextBase == 'ட' {
			return "t"
		}
		if wordPos == 0 || (hasPulli && nextBase == 0) {
			return "t"
		}
		return "d"
	case 'த':
		if prevHasPulli && (prevBase == 'ந' || prevBase == 'ன') {
			return "dh"
		}
		if hasPulli && nextBase == 'த' {
			return ""
		}
		return "th"
	case 'ப':
		if prevHasPulli && prevBase == 'ம' {
			return "b"
		}
		if (prevHasPulli && prevBase == 'ப') || (hasPulli && nextBase == 'ப') {
			return "p"
		}
		return "p"
	case 'ற':
		if hasPulli && nextBase == 'ற' {
			return "tt"
		}
		if prevHasPulli && prevBase == 'ன' {
			return "dr"
		}
		return "r"
	case 'ண', 'ந', 'ன':
		return "n"
	case 'ம':
		return "m"
	case 'ய':
		return "y"
	case 'ர':
		return "r"
	case 'ல', 'ள':
		return "l"
	case 'ழ':
		return "zh"
	case 'வ':
		return "v"
	case 'ஜ':
		return "j"
	case 'ஷ':
		return "sh"
	case 'ஸ':
		return "s"
	case 'ஹ':
		return "h"
	default:
		return ""
	}
}

func toPlainASCII(s string) string {
	var out strings.Builder
	out.Grow(len(s))
	for _, r := range s {
		switch r {
		case '…':
			out.WriteString("...")
		case '‘', '’':
			out.WriteByte('\'')
		case '“', '”':
			out.WriteByte('"')
		case '–', '—':
			out.WriteByte('-')
		default:
			if r <= unicode.MaxASCII {
				out.WriteRune(r)
			}
		}
	}
	return out.String()
}

func capitalizeFirstASCII(s string) string {
	for i := 0; i < len(s); i++ {
		c := s[i]
		if c >= 'a' && c <= 'z' {
			return s[:i] + string(c-'a'+'A') + s[i+1:]
		}
		if (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') {
			return s
		}
	}
	return s
}
