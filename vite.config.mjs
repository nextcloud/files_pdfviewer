/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { createAppConfig } from '@nextcloud/vite-config'

const l10nContent = readdirSync(path.resolve(import.meta.dirname, 'js', 'pdfjs', 'web', 'locale'))

export default createAppConfig({
	main: path.resolve(path.join('src', 'main.js')),
	admin: path.resolve(path.join('src', 'admin.js')),
	workersrc: path.resolve(path.join('src', 'workersrc.js')),
	'pdf.worker.polyfilled': path.resolve(path.join('src', 'pdf.worker.polyfilled.js')),
}, {
	// "js/pdfjs" is fetched separately by the "prebuild" script and must
	// survive the build.
	emptyOutputDirectory: false,
	extractLicenseInformation: {
		includeSourceMaps: true,
		overwriteLicenses: {
			// TODO: Remove if they fixed the license in the package.json
			'@nextcloud/axios': 'GPL-3.0-or-later',
			'@nextcloud/vue': 'AGPL-3.0-or-later',
			'nextcloud-vue-collections': 'AGPL-3.0-or-later',
		},
	},
	coreJS: {
		modules: [
			// Firefox < 144, Chromium < 145, Safari < 26.2
			'es.map.get-or-insert-computed',
			// Firefox < 137, Chromium < 147, Safari < 26.2
			'es.math.sum-precise',
			// Firefox < 133, Chromium < 140, Safari < 18.2
			'es.uint8-array.to-hex',
			// Firefox < 144, Chromium < 145, Safari < 26.2
			'es.weak-map.get-or-insert-computed',
		],
	},
	config: {
		// Strip comments; the extracted ".license" files above cover REUSE.
		esbuild: {
			legalComments: 'none',
		},
		// Add list of PDFjs supported languages.
		define: {
			SUPPORTED_LANGUAGES: JSON.stringify(l10nContent),
		},
		build: {
			rollupOptions: {
				// Keep the original module when imported from
				// "pdf.worker.polyfilled"
				external: [
					'./js/pdfjs/build/pdf.worker.mjs',
				],
				// Ensure that the re-export of "WorkerMessageHandler" in
				// "pdf.worker.polyfilled" is kept
				preserveEntrySignatures: 'exports-only',
			}
		}
	},
})
