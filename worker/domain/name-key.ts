// A flag like Scotland's: a black flag, tag letters, a cancel tag.
const FLAG_TAGS = String.raw`\u{1F3F4}[\u{E0020}-\u{E007E}]+\u{E007F}`
// A joiner between two emoji; a skin tone or emoji style may end the first.
const EMOJI_JOINER = String.raw`(?<=\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\u{FE0F})?)\u{200D}(?=\p{Extended_Pictographic})`
// Control and format characters (zero-width, bidi overrides) go, so a name
// can't pass for another one. The two above stay, so emoji keep whole.
const INVISIBLE = new RegExp(
	String.raw`(${FLAG_TAGS})|(${EMOJI_JOINER})|[\p{Cc}\p{Cf}]`,
	"gu",
)

export const cleanName = (name: string) =>
	name
		.normalize("NFC")
		.replace(/\s+/g, " ")
		.replace(
			INVISIBLE,
			(_, flag?: string, joiner?: string) => flag ?? joiner ?? "",
		)
		.replace(/ +/g, " ")
		.trim()

export const nameKey = (name: string) => cleanName(name).toLocaleLowerCase("cs")

// How a name reads: compatibility forms folded (fullwidth Ｅｖａ is Eva),
// invisible characters dropped, letter case ignored; diacritics still count.
export const lookAlikeKey = (name: string) =>
	name
		.normalize("NFKC")
		.replace(/[\p{Cc}\p{Cf}]/gu, "")
		.replace(/\s+/g, " ")
		.trim()
		.toLocaleLowerCase("cs")
