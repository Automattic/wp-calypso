import { isTestModeEnvironment } from '@automattic/zendesk-client';

/**
 * Whether posts must stay out of the real forums. Calypso Live isn't in Zendesk's test mode, but it's
 * only used for testing.
 */
export const isForumTestEnvironment = () =>
	isTestModeEnvironment() || window.location.hostname.endsWith( '.calypso.live' );
