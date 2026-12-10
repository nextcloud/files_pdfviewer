<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Files_PDFViewer\AuditLog;

use OCP\Log\Audit\CriticalActionPerformedEvent;

/**
 * Operation identifiers of the admin audit log entries emitted by this app.
 */
enum Operation: string {
	case ScriptingUpdated = 'files_pdfviewer.scripting.updated';

	/**
	 * Builds the audit event.
	 *
	 * @param array<string, string|int> $parameters named scalar parameters
	 */
	public function event(string $message, array $parameters = []): CriticalActionPerformedEvent {
		return new CriticalActionPerformedEvent($message, $parameters, false, $this->value);
	}
}
