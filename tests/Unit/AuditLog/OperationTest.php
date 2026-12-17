<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Files_PDFViewer\Tests\Unit\AuditLog;

use OCA\Files_PDFViewer\AuditLog\Operation;
use Test\TestCase;

class OperationTest extends TestCase {
	public function testServerAcceptsEveryOperationId(): void {
		foreach (Operation::cases() as $operation) {
			$this->assertSame($operation->value, $operation->event('message')->getOperation());
		}
	}

	public function testEventCarriesMessageParametersAndOperation(): void {
		$event = Operation::ScriptingUpdated->event('PDF scripting was set to %s', ['enabled' => 'yes']);

		$this->assertSame('PDF scripting was set to %s', $event->getLogMessage());
		$this->assertSame(['enabled' => 'yes'], $event->getParameters());
		$this->assertSame('files_pdfviewer.scripting.updated', $event->getOperation());
	}
}
