/**
 * @vitest-environment jsdom
 */

import {
	clearAuthApproval,
	getPersistedAuthApproval,
	isAuthApprovalPersisted,
	persistAuthApproval,
} from '../persistence-utils';

const CLIENT_ID = 98765;
const STATE = '1';
const USERNAME = 'auser';

describe( 'auth approval', () => {
	afterEach( () => {
		clearAuthApproval();
	} );

	test( 'matches the same site, local user and WordPress.com user', () => {
		persistAuthApproval( CLIENT_ID, STATE, USERNAME );
		expect( isAuthApprovalPersisted( CLIENT_ID, STATE, USERNAME ) ).toBe( true );
	} );

	test( 'does not match another site, local user or WordPress.com user', () => {
		persistAuthApproval( CLIENT_ID, STATE, USERNAME );
		expect( isAuthApprovalPersisted( CLIENT_ID + 1, STATE, USERNAME ) ).toBe( false );
		expect( isAuthApprovalPersisted( CLIENT_ID, '2', USERNAME ) ).toBe( false );
		expect( isAuthApprovalPersisted( CLIENT_ID, STATE, 'someoneelse' ) ).toBe( false );
	} );

	test( 'is not recorded without a site, local user or WordPress.com user', () => {
		persistAuthApproval( CLIENT_ID, STATE, undefined );
		persistAuthApproval( CLIENT_ID, undefined, USERNAME );
		persistAuthApproval( undefined, STATE, USERNAME );
		expect( isAuthApprovalPersisted( CLIENT_ID, STATE, undefined ) ).toBe( false );
		expect( isAuthApprovalPersisted( CLIENT_ID, undefined, USERNAME ) ).toBe( false );
		expect( isAuthApprovalPersisted( undefined, STATE, USERNAME ) ).toBe( false );
	} );

	test( 'carries the account confirmation only when given', () => {
		persistAuthApproval( CLIENT_ID, STATE, USERNAME );
		expect( getPersistedAuthApproval( CLIENT_ID, STATE, USERNAME ) ).toEqual( {
			accountConfirmed: false,
		} );
		persistAuthApproval( CLIENT_ID, STATE, USERNAME, true );
		expect( getPersistedAuthApproval( CLIENT_ID, STATE, USERNAME ) ).toEqual( {
			accountConfirmed: true,
		} );
		expect( isAuthApprovalPersisted( CLIENT_ID, STATE, USERNAME ) ).toBe( true );
		expect( getPersistedAuthApproval( CLIENT_ID, STATE, 'someoneelse' ) ).toBeNull();
	} );

	test( 'is gone once cleared', () => {
		persistAuthApproval( CLIENT_ID, STATE, USERNAME );
		clearAuthApproval();
		expect( isAuthApprovalPersisted( CLIENT_ID, STATE, USERNAME ) ).toBe( false );
	} );
} );
