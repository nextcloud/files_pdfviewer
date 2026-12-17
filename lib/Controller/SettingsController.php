<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Files_PDFViewer\Controller;

use OCA\Files_PDFViewer\AppInfo\Application;
use OCA\Files_PDFViewer\AuditLog\Operation;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\OCSController;
use OCP\EventDispatcher\IEventDispatcher;
use OCP\IConfig;
use OCP\IRequest;

class SettingsController extends OCSController {

	public function __construct(
		IRequest $request,
		private IConfig $config,
		private IEventDispatcher $eventDispatcher,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	/**
	 * Get current PDF viewer settings
	 */
	public function getSettings(): DataResponse {
		$enableScripting = $this->config->getAppValue(
			Application::APP_ID,
			'enable_scripting',
			'no'
		) === 'yes';

		return new DataResponse([
			'enableScripting' => $enableScripting,
		]);
	}

	/**
	 * Update PDF enable scripting setting
	 */
	public function setEnableScripting(bool $enableScripting): DataResponse {
		$this->config->setAppValue(
			Application::APP_ID,
			'enable_scripting',
			$enableScripting ? 'yes' : 'no'
		);
		$this->eventDispatcher->dispatchTyped(Operation::ScriptingUpdated->event(
			'PDF scripting was set to %s',
			['enabled' => $enableScripting ? 'yes' : 'no'],
		));

		return new DataResponse([
			'enableScripting' => $enableScripting,
		]);
	}
}
