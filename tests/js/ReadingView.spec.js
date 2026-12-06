/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ReadingView from '../../src/components/ReadingView.vue'

/**
 * A pdf.js document with the given text items on each page.
 *
 * @param {object[][]} pages the text items of each page
 */
function pdfDocument(pages) {
	return {
		numPages: pages.length,
		getPage: async (number) => ({ getTextContent: async () => ({ items: pages[number - 1] }) }),
	}
}

/**
 * A line of text.
 *
 * @param {string} str the text
 * @param {number} y the baseline
 * @param {number} size the font size
 */
function line(str, y, size = 11) {
	return { str, transform: [size, 0, 0, size, 72, y], width: 100, height: size, hasEOL: true }
}

describe('ReadingView', () => {
	it('shows the headings and paragraphs of the document', async () => {
		const wrapper = mount(ReadingView, {
			props: { pdfDocument: pdfDocument([[line('Minutes', 740, 18), line('Everybody was there for the meeting.', 700)]]) },
		})
		await flushPromises()

		expect(wrapper.find('h2').text()).toBe('Minutes')
		expect(wrapper.find('p').text()).toBe('Everybody was there for the meeting.')
		expect(wrapper.emitted('close')).toBeUndefined()
	})

	it('shows text as text, never as markup', async () => {
		const wrapper = mount(ReadingView, {
			props: { pdfDocument: pdfDocument([[line('<img src=x onerror=alert(1)> is shown as it is written.', 700)]]) },
		})
		await flushPromises()

		expect(wrapper.find('img').exists()).toBe(false)
		expect(wrapper.find('p').text()).toContain('<img src=x onerror=alert(1)>')
	})

	it('goes back to the pages when there is no text, as in a scan', async () => {
		const wrapper = mount(ReadingView, { props: { pdfDocument: pdfDocument([[]]) } })
		await flushPromises()

		expect(wrapper.emitted('close')).toHaveLength(1)
	})

	it('points to the pages with no text, and opens them', async () => {
		const text = [line('Everybody was there for the meeting, from the start to the very end.', 700)]
		const wrapper = mount(ReadingView, { props: { pdfDocument: pdfDocument([text, [], [], text, []]) } })
		await flushPromises()

		const buttons = wrapper.findAll('.files-pdfviewer-reading__pages button')
		expect(buttons.map((b) => b.text())).toEqual(['Pages 2 to 3 have no text: see them', 'Page 5 has no text: see it'])
		await buttons[0].trigger('click')
		expect(wrapper.emitted('showPage')).toEqual([[2]])
	})

	it('goes back to the pages with its button', async () => {
		const wrapper = mount(ReadingView, {
			props: { pdfDocument: pdfDocument([[line('Everybody was there for the meeting.', 700)]]) },
		})
		await flushPromises()
		await wrapper.find('button').trigger('click')

		expect(wrapper.emitted('close')).toHaveLength(1)
	})
})
