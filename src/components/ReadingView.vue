<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
  -->
<template>
	<div class="files-pdfviewer-reading">
		<div class="files-pdfviewer-reading__bar">
			<NcButton variant="secondary" @click="$emit('close')">
				{{ t('files_pdfviewer', 'Show pages') }}
			</NcButton>
		</div>
		<p v-if="loading" class="files-pdfviewer-reading__loading">
			{{ t('files_pdfviewer', 'Preparing the reading mode…') }}
		</p>
		<article v-else class="files-pdfviewer-reading__text">
			<template v-for="(block, index) in shownBlocks" :key="index">
				<h2 v-if="block.type === 'heading'">
					{{ block.text }}
				</h2>
				<p v-else-if="block.type === 'pages'" class="files-pdfviewer-reading__pages">
					<NcButton variant="tertiary" @click="$emit('showPage', block.from)">
						{{ block.from === block.to
							? t('files_pdfviewer', 'Page {page} has no text: see it', { page: block.from })
							: t('files_pdfviewer', 'Pages {from} to {to} have no text: see them', { from: block.from, to: block.to }) }}
					</NcButton>
				</p>
				<p v-else>
					{{ block.text }}
				</p>
			</template>
		</article>
	</div>
</template>

<script>
import { t } from '@nextcloud/l10n'
import NcButton from '@nextcloud/vue/components/NcButton'
import logger from '../services/logger.js'
import { reflowText } from '../utils/reflowText.js'

/**
 * The text items of every page of a document.
 *
 * @param {object} pdfDocument the pdf.js document
 * @return {Promise<object[][]>}
 */
export async function documentText(pdfDocument) {
	const pages = []
	for (let number = 1; number <= pdfDocument.numPages; number++) {
		const page = await pdfDocument.getPage(number)
		const { items } = await page.getTextContent()
		pages.push(items)
	}
	return pages
}

export default {
	name: 'ReadingView',

	components: {
		NcButton,
	},

	props: {
		// the pdf.js document, as loaded in the page view
		pdfDocument: {
			type: Object,
			required: true,
		},
	},

	emits: ['close', 'showPage'],

	data() {
		return {
			loading: true,
			blocks: [],
		}
	},

	computed: {
		shownBlocks() {
			// Pages with no text in a row, such as photos, are pointed to
			// together
			const shown = []
			for (const block of this.blocks) {
				const last = shown[shown.length - 1]
				if (block.type !== 'page') {
					shown.push(block)
				} else if (last?.type === 'pages' && last.to === block.page - 1) {
					last.to = block.page
				} else {
					shown.push({ type: 'pages', from: block.page, to: block.page })
				}
			}
			return shown
		},
	},

	async mounted() {
		try {
			this.blocks = reflowText(await documentText(this.pdfDocument))
		} catch (error) {
			logger.error('The text of the PDF could not be read for the reading mode', { error })
		}
		this.loading = false
		if (!this.blocks.some((block) => block.type !== 'page')) {
			// No text to show (a scan, for example): back to the pages
			logger.info('No text to show in the reading mode')
			this.$emit('close')
		}
	},

	methods: {
		t,
	},
}
</script>

<style scoped lang="scss">
.files-pdfviewer-reading {
	position: absolute;
	inset: 0;
	overflow-y: auto;
	background-color: var(--color-main-background);
	color: var(--color-main-text);

	&__bar {
		position: sticky;
		top: 0;
		display: flex;
		justify-content: flex-end;
		padding: calc(var(--default-grid-baseline) * 2);
		background-color: var(--color-main-background);
	}

	&__loading {
		padding: calc(var(--default-grid-baseline) * 4);
		text-align: center;
	}

	&__text {
		max-width: 40em;
		margin: 0 auto;
		padding: 0 calc(var(--default-grid-baseline) * 4) calc(var(--default-grid-baseline) * 8);
		font-size: 1.125rem;
		line-height: 1.6;
		overflow-wrap: break-word;

		h2 {
			margin: 1.2em 0 0.5em;
			font-size: 1.3em;
			line-height: 1.3;
		}

		p {
			margin: 0 0 0.9em;
		}

		.files-pdfviewer-reading__pages {
			font-size: var(--default-font-size);
			font-style: italic;
		}
	}
}
</style>
