<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Files_PDFViewer\Tests\Unit\Controller;

use OCA\Files_PDFViewer\AuditLog\Operation;
use OCA\Files_PDFViewer\Controller\SettingsController;
use OCP\EventDispatcher\IEventDispatcher;
use OCP\IConfig;
use OCP\IRequest;
use OCP\Log\Audit\CriticalActionPerformedEvent;
use PHPUnit\Framework\Attributes\DataProvider;
use Test\TestCase;

class SettingsControllerTest extends TestCase {
	public static function enableScriptingProvider(): array {
		return [
			'enable' => [true, 'yes'],
			'disable' => [false, 'no'],
		];
	}

	#[DataProvider('enableScriptingProvider')]
	public function testSetEnableScriptingLogsAuditEvent(bool $enabled, string $value): void {
		$config = $this->createMock(IConfig::class);
		$config->expects($this->once())
			->method('setAppValue')
			->with('files_pdfviewer', 'enable_scripting', $value);

		$events = [];
		$eventDispatcher = $this->createMock(IEventDispatcher::class);
		$eventDispatcher->expects($this->once())
			->method('dispatchTyped')
			->willReturnCallback(static function (CriticalActionPerformedEvent $event) use (&$events): void {
				$events[] = $event;
			});

		$controller = new SettingsController($this->createMock(IRequest::class), $config, $eventDispatcher);
		$controller->setEnableScripting($enabled);

		$this->assertSame('PDF scripting was set to %s', $events[0]->getLogMessage());
		$this->assertSame(['enabled' => $value], $events[0]->getParameters());
		$this->assertSame(Operation::ScriptingUpdated->value, $events[0]->getOperation());
	}
}
