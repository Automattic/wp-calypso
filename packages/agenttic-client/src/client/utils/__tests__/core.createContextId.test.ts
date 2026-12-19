import { afterEach, describe, expect, it, vi } from 'vitest';
import { createContextId } from '../core';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe( 'createContextId', () => {
	afterEach( () => {
		vi.unstubAllGlobals();
	} );

	// The endpoint keeps only a UUID as the conversation's session; any other ID
	// starts a new conversation on every turn.
	it.each( [
		[ 'with crypto.randomUUID', globalThis.crypto ],
		[
			'on a plain-HTTP page, without crypto.randomUUID',
			{ getRandomValues: globalThis.crypto.getRandomValues.bind( globalThis.crypto ) },
		],
		[ 'without Web Crypto', undefined ],
	] )( 'returns a version 4 UUID %s', ( _, crypto ) => {
		vi.stubGlobal( 'crypto', crypto );

		expect( createContextId() ).toMatch( UUID_V4 );
	} );
} );
