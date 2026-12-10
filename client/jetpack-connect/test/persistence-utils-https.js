/**
 * @vitest-environment jsdom
 * @vitest-environment-options { "url": "https://wordpress.com/jetpack/connect/authorize" }
 */

import {
	clearAuthApproval,
	isAuthApprovalPersisted,
	persistAuthApproval,
} from '../persistence-utils';

const CLIENT_ID = 98765;
const STATE = '1';
const USERNAME = 'auser';
const APPROVAL = `${ CLIENT_ID }:${ STATE }:${ USERNAME }`;

describe( 'auth approval over HTTPS', () => {
	afterEach( () => {
		clearAuthApproval();
		document.cookie = 'jetpack_connect_auth_approved=; max-age=0; path=/';
	} );

	test( 'is stored in a __Host- cookie', () => {
		persistAuthApproval( CLIENT_ID, STATE, USERNAME );

		expect( document.cookie ).toMatch( /(^|; )__Host-jetpack_connect_auth_approved=/ );
		expect( document.cookie ).not.toMatch( /(^|; )jetpack_connect_auth_approved=/ );
		expect( isAuthApprovalPersisted( CLIENT_ID, STATE, USERNAME ) ).toBe( true );
	} );

	test( 'ignores an unprefixed cookie, which another *.wordpress.com host could set', () => {
		document.cookie = `jetpack_connect_auth_approved=${ APPROVAL }; path=/`;

		expect( isAuthApprovalPersisted( CLIENT_ID, STATE, USERNAME ) ).toBe( false );
	} );

	test( 'is gone once cleared', () => {
		persistAuthApproval( CLIENT_ID, STATE, USERNAME );
		clearAuthApproval();

		expect( isAuthApprovalPersisted( CLIENT_ID, STATE, USERNAME ) ).toBe( false );
	} );
} );
