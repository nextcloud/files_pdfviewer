/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { generateRemoteUrl } from '@nextcloud/router'
import { getCurrentUser } from '@nextcloud/auth'
import { getSharingToken } from '@nextcloud/sharing/public'

/**
 * Get the current dav root path
 * e.g /remote.php/dav/files/USERID
 * or /public.php/dav/files/SHARING_TOKEN for public shares
 */
export const getRootPath = function() {
	if (!isPublic()) {
		return generateRemoteUrl(`dav${getUserRoot()}`)
	} else {
		return generateRemoteUrl('dav').replace('/remote.php', '/public.php') + `/files/${getSharingToken()}`
	}
}

/**
 * Get the user root path relative to
 * the dav service endpoint
 */
export const getUserRoot = function() {
	if (isPublic()) {
		throw new Error('No user logged in')
	}

	return `/files/${getCurrentUser()?.uid}`
}

/**
 * Is the current user an unauthenticated user?
 */
export const isPublic = function() {
	return !getCurrentUser()
}
