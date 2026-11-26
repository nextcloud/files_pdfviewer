/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Turns the text of a PDF, as pdf.js gives it page by page, into headings and
// paragraphs that can be shown again as one column at the width of a phone.
// A PDF has no paragraphs, only glyphs placed on a page: they are rebuilt from
// the position and the size of each line.

// A line this much bigger than the body text is a heading.
const HEADING_RATIO = 1.15

// Two lines of a heading are at most this many times its font size apart.
const HEADING_GAP_RATIO = 1.6

// A gap between two lines bigger than this many times the usual line spacing
// of the document starts a new paragraph.
const PARAGRAPH_GAP_RATIO = 1.3

// Below this many characters per page, the PDF is most likely a scan, with no
// text to reflow.
const MIN_CHARACTERS_PER_PAGE = 20

const PAGE_NUMBER = /^\s*(?:(?:page|p\.)\s*)?[-–]?\s*\d+\s*[-–]?(?:\s*(?:\/|of|sur|de|von)\s*\d+)?\s*$/i
const LIST_ITEM = /^\s*(?:[•◦▪●‣∙·*–-]|\d{1,3}[.)]|[a-z][.)])\s/i
const SENTENCE_END = /[.!?:;»"”…)\]]\s*$/

/**
 * Font size of a text item, from its transform matrix.
 *
 * @param {object} item a pdf.js text item
 * @return {number}
 */
function fontSize(item) {
	const [, , c, d] = item.transform
	return Math.hypot(c, d) || item.height || 0
}

/**
 * A title spaced out letter by letter (« I N V I T A T I O N ») as words
 * (« INVITATION »). A wider space between two spaced out words is kept.
 *
 * @param {string} str the text of a pdf.js item
 * @return {string}
 */
export function closeSpacedLetters(str) {
	return str.split(/(\s{2,})/).map((part) => {
		const core = part.trim()
		// At least three single letters, each followed by one space
		return /^(?:\S )+\S$/u.test(core) && core.length >= 5
			? part.replace(core, core.replace(/ /g, ''))
			: part
	}).join('')
}

/**
 * The lines of one page, in reading order as pdf.js gives them.
 *
 * @param {object[]} items the pdf.js text items of the page
 * @return {{text: string, size: number, x: number, y: number, endX: number}[]}
 */
export function pageLines(items) {
	const lines = []
	let line = null
	let endX = 0
	let newLine = true

	for (const item of items) {
		// Marked content and empty items carry no text
		if (typeof item.str !== 'string' || !item.transform) {
			continue
		}

		const size = fontSize(item)
		const x = item.transform[4]
		const y = item.transform[5]

		if (item.str.trim() !== '') {
			if (newLine || !line || Math.abs(y - line.y) > Math.max(line.size, size) / 2) {
				line = { text: '', size, x, y, endX: x }
				lines.push(line)
			} else if (!/\s$/.test(line.text) && !/^\s/.test(item.str) && x - endX > size * 0.15) {
				line.text += ' '
			}
			line.text += closeSpacedLetters(item.str)
			// The line takes the size of its biggest text
			line.size = Math.max(line.size, size)
			endX = x + (item.width || 0)
			line.endX = Math.max(line.endX, endX)
			newLine = false
		}

		if (item.hasEOL) {
			newLine = true
		}
	}

	for (const l of lines) {
		l.text = l.text.replace(/\s+/g, ' ').trim()
	}
	return lines.filter((l) => l.text !== '')
}

/**
 * The font size of the body text: the one most of the characters use.
 *
 * @param {object[]} lines all the lines of the document
 * @return {number}
 */
function bodySize(lines) {
	const counts = new Map()
	for (const line of lines) {
		const size = Math.round(line.size * 2) / 2
		counts.set(size, (counts.get(size) || 0) + line.text.length)
	}
	let best = 0
	let bestCount = -1
	for (const [size, count] of counts) {
		if (count > bestCount) {
			best = size
			bestCount = count
		}
	}
	return best
}

/**
 * The most common value, rounded to half a point (the smaller one on a tie).
 *
 * @param {number[]} values the values
 * @return {number|undefined}
 */
function mostCommon(values) {
	const counts = new Map()
	for (const value of values) {
		const rounded = Math.round(value * 2) / 2
		counts.set(rounded, (counts.get(rounded) || 0) + 1)
	}
	let best
	let bestCount = 0
	for (const [value, count] of counts) {
		// On a tie, the smaller one: the spacing inside a paragraph
		if (count > bestCount || (count === bestCount && value < best)) {
			best = value
			bestCount = count
		}
	}
	return best
}

/**
 * The topmost and the bottommost lines of a page, wherever pdf.js gives them
 * in the reading order.
 *
 * @param {object[]} lines the lines of the page
 * @return {object[]}
 */
function edgeLines(lines) {
	if (lines.length < 2) {
		return []
	}
	const top = lines.reduce((a, b) => (b.y > a.y ? b : a))
	const bottom = lines.reduce((a, b) => (b.y < a.y ? b : a))
	return top === bottom ? [top] : [top, bottom]
}

/**
 * Remove the running headers and footers, and the page numbers: the topmost
 * or bottommost line of a page that is only a page number, or that comes back
 * on other pages, page number aside.
 *
 * @param {object[][]} pageLineLists the lines of each page, changed in place
 */
function removeRunningLines(pageLineLists) {
	const key = (line) => line.text.replace(/\d+/g, '#').toLowerCase()
	const counts = new Map()
	for (const lines of pageLineLists) {
		for (const edge of new Set(edgeLines(lines).map(key))) {
			counts.set(edge, (counts.get(edge) || 0) + 1)
		}
	}
	// Pages with no text (photos, scans) do not count
	const pagesWithText = pageLineLists.filter((lines) => lines.length > 0).length
	const running = (line) => {
		const count = counts.get(key(line)) || 0
		return PAGE_NUMBER.test(line.text) || (count >= 2 && count >= pagesWithText / 2)
	}
	for (const lines of pageLineLists) {
		for (const edge of edgeLines(lines)) {
			if (running(edge)) {
				lines.splice(lines.indexOf(edge), 1)
			}
		}
	}
}

/**
 * How the body text is laid out: its usual line spacing, and where its
 * lines end when the text is justified.
 *
 * @param {object[][]} pageLineLists the lines of each page
 * @param {number} body the font size of the body text
 * @return {{lineGap: number, rightEdge: number|null}}
 */
function bodyLayout(pageLineLists, body) {
	const isBody = (line) => Math.abs(line.size - body) < 0.5
	const gaps = []
	const ends = []
	for (const lines of pageLineLists) {
		for (let i = 0; i < lines.length; i++) {
			if (!isBody(lines[i])) {
				continue
			}
			ends.push(lines[i].endX)
			if (i > 0 && isBody(lines[i - 1])) {
				const gap = lines[i - 1].y - lines[i].y
				if (gap > 0 && gap < body * 3) {
					gaps.push(gap)
				}
			}
		}
	}
	const lineGap = mostCommon(gaps) || body * 1.2

	// Justified when most lines end at the same place: a shorter line
	// ending a sentence then ends its paragraph
	ends.sort((a, b) => a - b)
	const edge = ends[Math.floor(ends.length * 0.9)]
	const atEdge = ends.filter((end) => edge - end <= body).length
	const rightEdge = ends.length >= 5 && atEdge >= ends.length * 0.6 ? edge : null

	return { lineGap, rightEdge }
}

/**
 * Join a line to the text before it, mending a word cut at the end of a line.
 *
 * @param {string} text the text so far
 * @param {string} line the next line
 * @return {string}
 */
function join(text, line) {
	if (/\p{L}-$/u.test(text) && /^\p{Ll}/u.test(line)) {
		return text.slice(0, -1) + line
	}
	return text + ' ' + line
}

/**
 * Rebuild the headings and paragraphs of a document.
 *
 * @param {object[][]} pages the pdf.js text items of each page
 * @return {{type: 'heading'|'paragraph'|'page', text?: string, page?: number}[]}
 * a "page" block for each page with no text (photos, drawings), to be seen
 * in the page view; nothing when the whole document has (almost) no text, e.g.
 * a scan
 */
export function reflowText(pages) {
	const pageLineLists = pages.map((items) => pageLines(items))
	removeRunningLines(pageLineLists)

	const allLines = pageLineLists.flat()
	const characters = allLines.reduce((sum, line) => sum + line.text.length, 0)
	if (characters < MIN_CHARACTERS_PER_PAGE * Math.max(1, pages.length)) {
		return []
	}

	const body = bodySize(allLines)
	const { lineGap, rightEdge } = bodyLayout(pageLineLists, body)
	const blocks = []
	let block = null
	let previous = null

	for (const [index, lines] of pageLineLists.entries()) {
		if (lines.length === 0) {
			blocks.push({ type: 'page', page: index + 1 })
			block = null
			previous = null
			continue
		}
		let firstOfPage = true
		for (const line of lines) {
			const type = line.size >= body * HEADING_RATIO && line.text.length < 200 ? 'heading' : 'paragraph'

			let sameBlock = false
			if (block && previous && block.type === type) {
				if (type === 'heading') {
					// A heading over several lines, in the same size
					sameBlock = !firstOfPage && Math.abs(previous.size - line.size) < 0.5
						&& previous.y - line.y <= line.size * HEADING_GAP_RATIO
				} else if (LIST_ITEM.test(line.text)) {
					sameBlock = false
				} else if (firstOfPage) {
					// A sentence going on over the next page
					sameBlock = !SENTENCE_END.test(block.text)
				} else {
					const gap = previous.y - line.y
					const shortLastLine = rightEdge !== null && rightEdge - previous.endX > body * 2
						&& SENTENCE_END.test(previous.text)
					sameBlock = gap > 0 && gap <= lineGap * PARAGRAPH_GAP_RATIO && !shortLastLine
				}
			}

			if (sameBlock) {
				block.text = join(block.text, line.text)
			} else {
				block = { type, text: line.text }
				blocks.push(block)
			}
			previous = line
			firstOfPage = false
		}
	}

	return blocks
}

/**
 * Whether the reading mode should be shown first: on a screen as narrow as a
 * phone held upright, where a whole page is too small to read.
 *
 * @param {Window} win the window the viewer is shown in
 * @return {boolean}
 */
export function isNarrowScreen(win = window) {
	return Boolean(win.matchMedia?.('(max-width: 600px)').matches)
}
