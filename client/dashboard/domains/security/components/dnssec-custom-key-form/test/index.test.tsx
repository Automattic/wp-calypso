/**
 * @vitest-environment jsdom
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { DnsSecCustomKeyForm } from '..';
import { render } from '../../../../../test-utils';
import type { Domain } from '@automattic/api-core';

const domainName = 'example.com';
const publicKey =
	'mdsswUyr3DPW132mOi8V9xESWE8jTo0dxCjjnopKl+GqJxpVXckHAeF+KkxLbxILfDLUT0rAK9iUzy1L53eKGQ==';

const getDomain = ( customProps: Partial< Domain > = {} ) =>
	( {
		is_dnssec_enabled: false,
		...customProps,
	} ) as Domain;

function mockDomainRefetch() {
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.2/domain-details/${ domainName }/` )
		.query( true )
		.reply( 200, {} );
}

const otherPublicKey =
	'oJMRESz5E4gYzS/q6XDrvU1qMPYIjCWzJaOau8XNEZeqCYKD5ar0IRd8KqXXFJkqmVfRvMGPmM1x8fGAa2XhSA==';

const dnskey = ( flags: number, key: string ) => ( {
	dnskey: {
		flags,
		protocol: 3,
		algorithm: 13,
		public_key: key,
		rdata: `${ flags } 3 13 ${ key }`,
	},
} );

function mockSetKeys( cryptokeys: ReturnType< typeof dnskey >[] ) {
	const request = nock( 'https://public-api.wordpress.com' )
		.put( `/wpcom/v2/domains/dnssec/${ domainName }/`, { data: { cryptokeys } } )
		.reply( 200, { status: 'success' } );
	mockDomainRefetch();
	return request;
}

async function confirm( user: ReturnType< typeof userEvent.setup >, name: string ) {
	const dialog = await screen.findByRole( 'dialog' );
	await user.click( within( dialog ).getByRole( 'button', { name } ) );
}

describe( '<DnsSecCustomKeyForm>', () => {
	test( 'adds the DNSKEY at the registry after confirming', async () => {
		const user = userEvent.setup();
		const request = mockSetKeys( [ dnskey( 256, publicKey ) ] );

		render( <DnsSecCustomKeyForm domainName={ domainName } domain={ getDomain() } /> );

		await user.selectOptions( screen.getByRole( 'combobox', { name: /key type/i } ), '256' );
		await user.type(
			screen.getByRole( 'textbox', { name: /public key/i } ),
			`${ publicKey.slice( 0, 40 ) } ${ publicKey.slice( 40 ) }`
		);
		await user.click( screen.getByRole( 'button', { name: 'Add DNSKEY' } ) );
		await confirm( user, 'Add DNSKEY' );

		await waitFor( () => expect( request.isDone() ).toBe( true ) );
		const emptiedField = await screen.findByRole( 'textbox', { name: /public key/i } );
		await waitFor( () => expect( emptiedField ).toHaveValue( '' ) );
		expect( emptiedField ).not.toHaveAttribute( 'data-validity-visible' );
	} );

	test( 'keeps the current keys when adding another one', async () => {
		const user = userEvent.setup();
		const request = mockSetKeys( [ dnskey( 257, publicKey ), dnskey( 257, otherPublicKey ) ] );

		render(
			<DnsSecCustomKeyForm
				domainName={ domainName }
				domain={ getDomain( {
					is_dnssec_enabled: true,
					dnssec_records: { dnskey: [ `257 3 13 ${ publicKey }` ], ds_data: [] },
				} ) }
			/>
		);

		await user.click( screen.getByRole( 'textbox', { name: /public key/i } ) );
		await user.paste( otherPublicKey );
		await user.click( screen.getByRole( 'button', { name: 'Add DNSKEY' } ) );
		await confirm( user, 'Add DNSKEY' );

		await waitFor( () => expect( request.isDone() ).toBe( true ) );
	} );

	test( 'fills in the fields from a pasted DNSKEY record', async () => {
		const user = userEvent.setup();

		render( <DnsSecCustomKeyForm domainName={ domainName } domain={ getDomain() } /> );

		await user.click( screen.getByRole( 'textbox', { name: /public key/i } ) );
		await user.paste( `example.com. 3600 IN DNSKEY 256 3 15 ${ publicKey }` );

		expect( screen.getByRole( 'combobox', { name: /key type/i } ) ).toHaveValue( '256' );
		expect( screen.getByRole( 'combobox', { name: /algorithm/i } ) ).toHaveValue( '15' );
		expect( screen.getByRole( 'textbox', { name: /public key/i } ) ).toHaveValue( publicKey );
	} );

	test( 'asks for the DNSKEY public key when given a DS record digest', async () => {
		const user = userEvent.setup();

		render( <DnsSecCustomKeyForm domainName={ domainName } domain={ getDomain() } /> );

		await user.type(
			screen.getByRole( 'textbox', { name: /public key/i } ),
			'E2D3C916F6DEEAC73294E8268FB5885044A833FC5459588F4A9184CFC41A5766'
		);
		await user.click( screen.getByRole( 'button', { name: 'Add DNSKEY' } ) );

		expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		expect( await screen.findByText( /this looks like the digest of a ds record/i ) ).toBeVisible();
	} );

	test( 'removes one key and keeps the others', async () => {
		const user = userEvent.setup();
		const request = mockSetKeys( [ dnskey( 257, otherPublicKey ) ] );

		render(
			<DnsSecCustomKeyForm
				domainName={ domainName }
				domain={ getDomain( {
					is_dnssec_enabled: true,
					dnssec_records: {
						dnskey: [ `257 3 13 ${ publicKey }`, `257 3 13 ${ otherPublicKey }` ],
						ds_data: [],
					},
				} ) }
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Remove DNSKEY record 1' } ) );
		await confirm( user, 'Remove DNSKEY' );

		await waitFor( () => expect( request.isDone() ).toBe( true ) );
	} );

	test( 'turns DNSSEC off when removing the last key', async () => {
		const user = userEvent.setup();
		const request = nock( 'https://public-api.wordpress.com' )
			.delete( `/wpcom/v2/domains/dnssec/${ domainName }/` )
			.reply( 200, { status: 'success' } );
		mockDomainRefetch();

		render(
			<DnsSecCustomKeyForm
				domainName={ domainName }
				domain={ getDomain( {
					is_dnssec_enabled: true,
					dnssec_records: { dnskey: [ `257 3 13 ${ publicKey }` ], ds_data: [] },
				} ) }
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Remove DNSKEY record 1' } ) );
		await confirm( user, 'Remove DNSKEY' );

		await waitFor( () => expect( request.isDone() ).toBe( true ) );
	} );
} );
