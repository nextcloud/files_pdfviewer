/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// The general polyfills are injected by the build system

// This is processed as an external bundle by rollup, so the import becomes
// import './pdfjs/build/pdf.worker.mjs'
import { WorkerMessageHandler } from './js/pdfjs/build/pdf.worker.mjs'

// The re-export is needed by the fake worker in PDF.js. The real worker
// only needs to import "pdf.worker.js" to execute.
export { WorkerMessageHandler }
