<!--
  - SPDX-FileCopyrightText: 2018 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
  -->
<template>
	<template v-if="isDownloadable || allowViewWithoutDownload">
		<iframe
			ref="iframe"
			class="files-pdfviewer__iframe"
			:src="iframeSrc"
			@load="onIFrameLoaded" />
		<ReadingView
			v-if="readingDocument && readingMode"
			:pdfDocument="readingDocument"
			@close="readingMode = false"
			@showPage="showPage" />
	</template>
	<div v-else-if="!isRichDocumentsAvailable" id="emptycontent">
		<div class="icon-error" />
		<h3>{{ t('files_pdfviewer', 'To view a shared PDF file, the download needs to be allowed for this file share') }}</h3>
	</div>
</template>

<script>
import { showError } from '@nextcloud/dialogs'
import { Permission } from '@nextcloud/files'
import { loadState } from '@nextcloud/initial-state'
import { getLanguage, t } from '@nextcloud/l10n'
import { generateUrl } from '@nextcloud/router'
import { getHandlers, getViewer } from '@nextcloud/viewer'
import { markRaw } from 'vue'
import ReadingView from '../components/ReadingView.vue'
import logger from '../services/logger.js'
import uploadPdfFile from '../services/uploadPdfFile.js'
import { isDownloadable, isDownloadHidden } from '../utils/downloadRestrictions.js'
import { isNarrowScreen } from '../utils/reflowText.js'

// An open book (Material Design « menu_book », Apache-2.0)
const READING_MODE_ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M21 5c-1.1-.35-2.3-.5-3.5-.5-1.95 0-4.05.4-5.5 1.5-1.45-1.1-3.55-1.5-5.5-1.5S2.45 4.9 1 6v14.65c0 .25.25.5.5.5.1 0 .15-.05.25-.05C3.1 20.45 5.05 20 6.5 20c1.95 0 4.05.4 5.5 1.5 1.35-.85 3.8-1.5 5.5-1.5 1.65 0 3.35.3 4.75 1.05.1.05.15.05.25.05.25 0 .5-.25.5-.5V6c-.6-.45-1.25-.75-2-1zm0 13.5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-4.15.65-5.5 1.5V8c1.35-.85 3.8-1.5 5.5-1.5 1.2 0 2.4.15 3.5.5v11.5z'/%3E%3C/svg%3E"

export default {
	name: 'PDFView',

	components: {
		ReadingView,
	},

	inheritAttrs: false,
	props: {
		// the file on screen, handed over by the viewer
		file: {
			type: Object,
			required: true,
		},

		// the files the viewer was opened with
		files: {
			type: Array,
			default: () => [],
		},
	},

	emits: ['loaded'],

	data() {
		return {
			// Marked raw (see below): pdf.js's "eventBus" uses private class
			// fields, which break behind a Vue reactive proxy.
			PDFViewerApplication: null,
			// The loaded document, once it can be shown in the reading mode
			// (marked raw too, for the same reason)
			readingDocument: null,
			readingMode: false,
		}
	},

	computed: {
		iframeSrc() {
			// pdf.js decodes the parameter once, so it has to carry the
			// encoded URL: a name with a "#" would otherwise end the path
			return generateUrl('/apps/files_pdfviewer/?file={file}', {
				file: this.file.encodedSource,
			})
		},

		hideDownload() {
			return isDownloadHidden(this.file)
		},

		isDownloadable() {
			return isDownloadable(this.file)
		},

		allowViewWithoutDownload() {
			return loadState('files_pdfviewer', 'allowViewWithoutDownload', false)
		},

		isRichDocumentsAvailable() {
			// Installed is not enough: without a viewer handler there is
			// nothing to hand the file to, and it is as if it were not
			return 'richdocuments' in OC.appswebroots && getHandlers().has('richdocuments')
		},

		isEditable() {
			return (this.file.permissions & Permission.UPDATE) !== 0
		},

		canShowReadingMode() {
			// The reading mode shows the text as plain, selectable text, so
			// not when the share hides the download (text selection is
			// disabled then)
			return this.isDownloadable && !this.hideDownload
		},
	},

	watch: {
		file() {
			this.readingDocument = null
			this.readingMode = false
		},
	},

	async mounted() {
		if ((!this.isDownloadable && !this.allowViewWithoutDownload) || (this.hideDownload && this.isRichDocumentsAvailable)) {
			this.$emit('loaded')

			if (this.isRichDocumentsAvailable) {
				logger.info('PDF file is not downloadable or has a hidden download, but "richdocuments" is available, so falling back to it')

				// Opening over the viewer keeps the opener's onClose, so
				// passing no options here loses nothing it needs on close
				getViewer().open(this.files.length > 0 ? this.files : [this.file], this.file, undefined, 'richdocuments')
			}

			return
		}

		document.addEventListener('webviewerloaded', this.handleWebviewerloaded)

		this.$emit('loaded')
		this.$nextTick(function() {
			this.$refs.iframe?.focus()
		})
	},

	beforeUnmount() {
		document.removeEventListener('webviewerloaded', this.handleWebviewerloaded)
	},

	methods: {
		t,

		onIFrameLoaded() {
			if (this.isEditable) {
				this.$nextTick(() => {
					this.getDownloadElement().removeAttribute('hidden')
					this.getSecondaryDownloadElement().removeAttribute('hidden')
				})
			}
		},

		getIframeDocument() {
			// $refs are not reactive, so a method is used instead of a computed
			// property for clarity.
			return this.$refs.iframe.contentDocument
		},

		getDownloadElement() {
			return this.getIframeDocument().getElementById('downloadButton')
		},

		getSecondaryDownloadElement() {
			return this.getIframeDocument().getElementById('secondaryDownload')
		},

		getViewerTemplateParameter(head, parameterName) {
			// templates/viewer.php provides the PDF viewer parameters in the
			// data attributes of the head element.
			return head.getAttribute('data-' + parameterName)
		},

		initializePDFViewerApplicationOptions() {
			const PDFViewerApplicationOptions = this.$refs.iframe.contentWindow.PDFViewerApplicationOptions
			const head = this.getIframeDocument().getElementsByTagName('head')[0]

			PDFViewerApplicationOptions.setAll({
				// Preferences override options, so they must be disabled for
				// "externalLinkTarget" and "annotationMode" to take effect.
				// Since 4.5.136 default preferences no longer override options, but
				// "pdfjs.preferences" from local storage still do. A warning is
				// also printed by PDF.js if preferences are not disabled and an
				// overridable option is used.
				// https://github.com/mozilla/pdf.js/pull/18413
				disablePreferences: true,
				// TODO https://github.com/mozilla/pdf.js/pull/14424#issuecomment-1092947792
				externalLinkTarget: 2,
				workerSrc: this.getViewerTemplateParameter(head, 'workersrc'),
				cMapUrl: this.getViewerTemplateParameter(head, 'cmapurl'),
				sandboxBundleSrc: this.getViewerTemplateParameter(head, 'sandbox'),
				enablePermissions: true,
				imageResourcesPath: this.getViewerTemplateParameter(head, 'imageresourcespath'),
				standardFontDataUrl: this.getViewerTemplateParameter(head, 'standardfontdataurl'),
				iccUrl: this.getViewerTemplateParameter(head, 'iccurl'),
				wasmUrl: this.getViewerTemplateParameter(head, 'wasmurl'),
				enableScripting: this.getViewerTemplateParameter(head, 'enablescripting') === 'true',
				enableSignatureEditor: true,
			})

			const language = getLanguage()
			const supportedLanguages = SUPPORTED_LANGUAGES
			// If the user language is supported we use that language,
			// if the unflavored language is supported we use that,
			// and if nothing is supported we do not set it as that would fallback to English but we let PDFjs use the browser language.
			if (supportedLanguages.includes(language)) {
				// Set the language to the user configured value instead of
				// defaulting to the browser language
				PDFViewerApplicationOptions.set('localeProperties', { lang: language })
			} else {
				// Sometimes a flavored language is not named correctly (PDFjs uses iso639-2 and Nextcloud iso639-1)
				const unflavoredLanguage = language.split('-')[0]
				if (supportedLanguages.includes(unflavoredLanguage) || supportedLanguages.find((language) => language.startsWith(`${unflavoredLanguage}-`))) {
					PDFViewerApplicationOptions.set('localeProperties', { lang: unflavoredLanguage })
				}
			}

			if (!this.isEditable) {
				// AnnotationMode.ENABLE value is 1 in PDF.js, which shows
				// forms, but does not allow to interact with them
				PDFViewerApplicationOptions.set('annotationMode', 1)

				// AnnotationEditorType.DISABLE value is -1 in PDF.js, which
				// prevents editing annotations
				PDFViewerApplicationOptions.set('annotationEditorMode', -1)
			}
		},

		initializePDFViewerApplication() {
			this.PDFViewerApplication = markRaw(this.$refs.iframe.contentWindow.PDFViewerApplication)

			this.PDFViewerApplication.save = this.handleSave

			// Not all fields of PDFViewerApplication are reactive.
			// Specifically, it can not be known if annotations were created by
			// watching "pdfDocument.annotationStorage.size" (maybe because
			// "size" is a getter based on a private field, so it does not work
			// even if the rest of the chain is skipped and "size" is directly
			// watched). However, "annotationStorage" has callbacks used by
			// PDFViewerApplication to know when an annotation was set, so that
			// callback can be wrapped to also enable the save button.
			this.PDFViewerApplication.eventBus.on('documentinit', () => {
				const annotationStorage = this.PDFViewerApplication.pdfDocument.annotationStorage

				const onSetModifiedOriginal = annotationStorage.onSetModified
				annotationStorage.onSetModified = (...args) => {
					onSetModifiedOriginal(...args)

					this.getDownloadElement().removeAttribute('disabled')
					this.getSecondaryDownloadElement().removeAttribute('disabled')
				}
			})

			// On a phone, a whole page is too small to read: the text is
			// shown first as one column at the width of the screen
			this.PDFViewerApplication.eventBus.on('documentloaded', () => {
				this.onDocumentLoaded(isNarrowScreen(this.$refs.iframe.contentWindow))
			})

			if (this.hideDownload || (!this.isDownloadable && this.allowViewWithoutDownload)) {
				const pdfViewer = this.getIframeDocument().querySelector('.pdfViewer')

				if (pdfViewer) {
					pdfViewer.classList.add('disabledTextSelection')
				}

				// Disable download function when downloads are hidden, as even
				// if the buttons in the UI are hidden the download could still
				// be triggered with Ctrl|Meta+S.
				this.PDFViewerApplication.download = () => {
				}

				// Disable printing service when downloads are hidden, as even
				// if the buttons in the UI are hidden the printing could still
				// be triggered with Ctrl|Meta+P.
				// Abuse the "supportsPrinting" parameter, which signals that
				// the browser does not fully support printing, to make
				// PDFViewer disable the printing service.
				// "supportsPrinting" is a getter function, so it needs to be
				// deleted before replacing it with a simple value.
				delete this.PDFViewerApplication.supportsPrinting
				this.PDFViewerApplication.supportsPrinting = false

				// When printing is not supported a warning is shown by the
				// default "beforePrint" function when trying to print. That
				// function needs to be replaced with an empty one to prevent
				// that warning to be shown.
				this.PDFViewerApplication.beforePrint = () => {
				}

				logger.info('Download, print and user interaction disabled')
			} else {
				logger.info('Download and print available')
			}

			const PDFViewerApplicationOptions = this.$refs.iframe.contentWindow.PDFViewerApplicationOptions

			logger.debug('Initialized files_pdfviewer', PDFViewerApplicationOptions.getAll())
		},

		onDocumentLoaded(narrowScreen) {
			if (!this.canShowReadingMode) {
				return
			}
			this.readingDocument = markRaw(this.PDFViewerApplication.pdfDocument)
			this.addReadingModeButton()
			this.readingMode = narrowScreen
		},

		// « Reading mode », first in the » menu of the toolbar.
		addReadingModeButton() {
			const document = this.getIframeDocument?.()
			const menu = document?.getElementById('secondaryToolbarButtonContainer')
			if (!menu || document.getElementById('nextcloudReadingModeButton')) {
				return
			}

			const button = document.createElement('button')
			button.id = 'nextcloudReadingModeButton'
			button.type = 'button'
			button.className = 'toolbarButton labeled'
			const label = document.createElement('span')
			label.textContent = t('files_pdfviewer', 'Reading mode')
			button.append(label)
			button.addEventListener('click', () => {
				this.PDFViewerApplication.secondaryToolbar?.close()
				this.readingMode = true
			})
			menu.prepend(button)

			// Its icon, an open book, drawn like the other icons of the menu
			const style = document.createElement('style')
			style.id = 'nextcloudReadingModeStyle'
			style.textContent = `:is(#secondaryToolbar #secondaryToolbarButtonContainer) #nextcloudReadingModeButton::before {
	-webkit-mask-image: url("${READING_MODE_ICON}");
	mask-image: url("${READING_MODE_ICON}");
}`
			document.head.append(style)
		},

		showPage(page) {
			this.readingMode = false
			this.PDFViewerApplication.page = page
		},

		handleWebviewerloaded() {
			this.initializePDFViewerApplicationOptions()

			// PDFViewerApplication can not be set when the "webviewerloaded"
			// event is dispatched, as at this point the application was not
			// initialized yet; some of its getters expect the
			// PDFViewerApplication to have been initialized when called, and
			// assigning the property causes Vue to apply reactivity on its
			// attributes, so this would cause an exception to be thrown (for
			// example, for PDFViewerApplication.page, as its getter expects
			// PDFViewerApplication.pdfViewer to be set already and thus uses it
			// unconditionally).
			this.$refs.iframe.contentWindow.PDFViewerApplication.initializedPromise.then(() => {
				this.initializePDFViewerApplication()
			})
		},

		handleSave() {
			const downloadElement = this.getDownloadElement()
			downloadElement.setAttribute('disabled', 'disabled')
			downloadElement.classList.add('icon-loading-small')

			const secondaryDownloadElement = this.getSecondaryDownloadElement()
			secondaryDownloadElement.setAttribute('disabled', 'disabled')
			secondaryDownloadElement.classList.add('icon-loading-small')

			logger.info('PDF Document with annotation is being saved')

			return this.PDFViewerApplication.pdfDocument.saveDocument().then((data) => {
				return uploadPdfFile(this.file.encodedSource, data)
			}).then(() => {
				logger.info('File uploaded successfully')
			}).catch((error) => {
				logger.error('Error uploading file:', error)

				showError(t('files_pdfviewer', 'File upload failed.'))

				// Enable button again only if the upload failed; if it was
				// successful it will be enabled again when a new annotation is
				// added.
				downloadElement.removeAttribute('disabled')
				secondaryDownloadElement.removeAttribute('disabled')
			}).finally(() => {
				downloadElement.classList.remove('icon-loading-small')
				secondaryDownloadElement.classList.remove('icon-loading-small')
			})
		},
	},
}
</script>
