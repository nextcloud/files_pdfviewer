/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { describe, expect, it } from 'vitest'
import { closeSpacedLetters, isNarrowScreen, pageLines, reflowText } from '../../src/utils/reflowText.js'

/**
 * A pdf.js text item.
 *
 * @param {string} str the text
 * @param {number} x where it starts
 * @param {number} y the baseline (from the bottom of the page)
 * @param {object} options size, width, hasEOL
 */
function item(str, x, y, { size = 11, width = str.length * size * 0.5, hasEOL = true } = {}) {
	return { str, transform: [size, 0, 0, size, x, y], width, height: size, hasEOL }
}

/**
 * Lines of body text, one under the other, at the usual line spacing.
 *
 * @param {string[]} texts the lines
 * @param {number} top the baseline of the first line
 * @param {number} size the font size
 */
function lines(texts, top, size = 11) {
	return texts.map((text, i) => item(text, 72, top - i * size * 1.2, { size }))
}

describe('pageLines', () => {
	it('puts the items of one line together, with the spaces between words', () => {
		const result = pageLines([
			item('Hello', 72, 700, { hasEOL: false }),
			item('world', 110, 700, { hasEOL: false }),
			item('', 0, 0, { hasEOL: true }),
			item('Second line', 72, 686),
		])

		expect(result.map((l) => l.text)).toEqual(['Hello world', 'Second line'])
	})

	it('adds no space inside a word cut in two items', () => {
		const result = pageLines([
			item('Nextc', 72, 700, { hasEOL: false, width: 27.5 }),
			item('loud', 99.5, 700),
		])

		expect(result[0].text).toBe('Nextcloud')
	})
})

describe('reflowText', () => {
	it('rebuilds headings and paragraphs from the lines of a page', () => {
		const page = [
			item('Meeting minutes', 72, 740, { size: 18 }),
			...lines(['The meeting started at nine with', 'everybody present.'], 710),
			...lines(['The budget was approved.'], 670),
		]

		expect(reflowText([page])).toEqual([
			{ type: 'heading', text: 'Meeting minutes' },
			{ type: 'paragraph', text: 'The meeting started at nine with everybody present.' },
			{ type: 'paragraph', text: 'The budget was approved.' },
		])
	})

	it('mends a word cut at the end of a line, but keeps a real hyphen', () => {
		const page = lines(['The commit-', 'tee met in the multi-', 'Purpose room of the building today.'], 700)

		expect(reflowText([page])[0].text).toBe('The committee met in the multi- Purpose room of the building today.')
	})

	it('goes on with a sentence cut by the end of a page, without the page numbers', () => {
		const first = [...lines(['A sentence that goes on'], 700), item('1', 300, 40)]
		const second = [
			item('Page 2 of 2', 300, 770),
			...lines(['over the next page.'], 700),
			...lines(['Another paragraph starts here, and it goes', 'on over two lines.'], 680),
		]

		expect(reflowText([first, second])).toEqual([
			{ type: 'paragraph', text: 'A sentence that goes on over the next page.' },
			{ type: 'paragraph', text: 'Another paragraph starts here, and it goes on over two lines.' },
		])
	})

	it('starts a new paragraph for each item of a list', () => {
		const page = lines(['Things to bring to the meeting:', '• the agenda of the day', '• the minutes of last week'], 700)

		expect(reflowText([page]).map((b) => b.text)).toEqual([
			'Things to bring to the meeting:',
			'• the agenda of the day',
			'• the minutes of last week',
		])
	})

	it('leaves out a running footer, and points to the pages with no text', () => {
		const footer = (n) => item(`Minutes of the meeting – page ${n}`, 72, 30, { size: 8 })
		const pages = [
			[...lines(['First page of the minutes, with the agenda of the day.'], 700), footer(1)],
			[...lines(['Second page of the minutes, with all the decisions taken.'], 700), footer(2)],
			[],
		]

		expect(reflowText(pages)).toEqual([
			{ type: 'paragraph', text: 'First page of the minutes, with the agenda of the day.' },
			{ type: 'paragraph', text: 'Second page of the minutes, with all the decisions taken.' },
			{ type: 'page', page: 3 },
		])
	})

	it('keeps the lines of a double-spaced paragraph together', () => {
		const page = [
			...lines(['A paragraph written with', 'double line spacing, as a', 'school paper often is.'], 700, 11).map((it, i) => {
				it.transform[5] = 700 - i * 26
				return it
			}),
			...lines(['The next paragraph.'], 700 - 2 * 26 - 40),
		]

		expect(reflowText([page]).map((b) => b.text)).toEqual([
			'A paragraph written with double line spacing, as a school paper often is.',
			'The next paragraph.',
		])
	})

	it('ends a paragraph on a short line in a justified text', () => {
		const justified = (text, y, width = 450) => item(text, 72, y, { width })
		const page = [
			justified('A justified paragraph has all its lines ending at', 700),
			justified('the same place on the right, except its last one.', 686.8),
			justified('That one is shorter.', 673.6, 120),
			justified('A new paragraph starts right under it, with no gap', 660.4),
			justified('between the two of them, as is common in letters.', 647.2),
			justified('Its last line is short too.', 634, 150),
		]

		expect(reflowText([page]).map((b) => b.text)).toEqual([
			'A justified paragraph has all its lines ending at the same place on the right, except its last one. That one is shorter.',
			'A new paragraph starts right under it, with no gap between the two of them, as is common in letters. Its last line is short too.',
		])
	})

	it('finds nothing to show in a scan', () => {
		expect(reflowText([[], []])).toEqual([])
		expect(reflowText([[item('3', 300, 40)]])).toEqual([])
	})
})

describe('isNarrowScreen', () => {
	it('is true on a screen as narrow as a phone held upright', () => {
		const query = (width) => ({ matchMedia: (q) => ({ matches: width <= Number(q.match(/\d+/)[0]) }) })

		expect(isNarrowScreen(query(412))).toBe(true)
		expect(isNarrowScreen(query(1280))).toBe(false)
		expect(isNarrowScreen({})).toBe(false)
	})
})

describe('closeSpacedLetters', () => {
	it('puts back together a title spaced out letter by letter', () => {
		expect(closeSpacedLetters('I N V I T A T I O N')).toBe('INVITATION')
		expect(closeSpacedLetters('P R I V É E')).toBe('PRIVÉE')
	})

	it('keeps the wider space between two spaced out words', () => {
		expect(closeSpacedLetters('I N V I T A T I O N   P R I V É E')).toBe('INVITATION   PRIVÉE')
	})

	it('leaves ordinary text as it is', () => {
		expect(closeSpacedLetters('Il y a 3 à 4 jours')).toBe('Il y a 3 à 4 jours')
		expect(closeSpacedLetters('a b')).toBe('a b')
	})

	it('gives the title of the invitation (as pdf.js reads it) with one space between its words', () => {
		const items = [
			item('I N V I T A T I O N', 72.4, 786, { size: 7, width: 58.1, hasEOL: false }),
			item(' ', 130.5, 786, { size: 7, width: 7.4, hasEOL: false }),
			item('P R I V É E', 136.1, 786, { size: 7, width: 34.6, hasEOL: false }),
		]
		expect(pageLines(items).map((l) => l.text)).toEqual(['INVITATION PRIVÉE'])
	})
})
