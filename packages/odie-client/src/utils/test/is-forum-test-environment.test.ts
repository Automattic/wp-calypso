// @vitest-environment node

import { isTestModeEnvironment } from '@automattic/zendesk-client';
import { afterEach, expect, it, type Mock, vi } from 'vitest';
import { isForumTestEnvironment } from '../is-forum-test-environment';

vi.mock( '@automattic/zendesk-client', () => ( { isTestModeEnvironment: vi.fn() } ) );

afterEach( () => vi.unstubAllGlobals() );

it.each( [
	{ hostname: 'example-container.calypso.live', isTestMode: false, expected: true },
	{ hostname: 'my.localhost', isTestMode: true, expected: true },
	{ hostname: 'my.wordpress.com', isTestMode: false, expected: false },
] )( 'returns $expected on $hostname', ( { hostname, isTestMode, expected } ) => {
	vi.stubGlobal( 'window', { location: { hostname } } );
	( isTestModeEnvironment as Mock ).mockReturnValue( isTestMode );

	expect( isForumTestEnvironment() ).toBe( expected );
} );
