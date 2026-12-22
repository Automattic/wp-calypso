/**
 * @vitest-environment jsdom
 */
import { domainQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { DnsSecCustomKeyForm } from '..';
import { queryClient, render, renderLoaded } from '../../../../../test-utils';
import type { Domain } from '@automattic/api-core';

const domainName = 'example.com';
const publicKey =
	'mdsswUyr3DPW132mOi8V9xESWE8jTo0dxCjjnopKl+GqJxpVXckHAeF+KkxLbxILfDLUT0rAK9iUzy1L53eKGQ==';

const getDomain = ( customProps: Partial< Domain > = {} ) =>
	( {
		is_dnssec_enabled: false,
		...customProps,
	} ) as Domain;

function interceptDomain() {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.2/domain-details/${ domainName }/` )
		.query( true );
}

function domainWithKeys( ...keys: string[] ) {
	return getDomain( {
		is_dnssec_enabled: true,
		dnssec_records: { dnskey: keys.map( ( key ) => `257 3 13 ${ key }` ), ds_data: [] },
	} );
}

function DomainKeyForm() {
	const { data } = useSuspenseQuery( domainQuery( domainName ) );
	return <DnsSecCustomKeyForm domainName={ domainName } domain={ data } />;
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
	return nock( 'https://public-api.wordpress.com' )
		.put( `/wpcom/v2/domains/dnssec/${ domainName }/`, { data: { cryptokeys } } )
		.reply( 200, { status: 'success' } );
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

	test( 'waits for the updated key list before allowing another edit', async () => {
		const user = userEvent.setup();
		const { promise, resolve } = Promise.withResolvers< void >();
		interceptDomain().reply( 200, domainWithKeys( publicKey ) );
		const refresh = interceptDomain().reply( async () => {
			await promise;
			return [ 200, domainWithKeys( publicKey, otherPublicKey ) ];
		} );
		mockSetKeys( [ dnskey( 257, publicKey ), dnskey( 257, otherPublicKey ) ] );

		await renderLoaded( <DomainKeyForm />, { queryClient } );
		const remove = screen.getByRole( 'button', { name: 'Remove DNSKEY record 1' } );

		await user.click( screen.getByRole( 'textbox', { name: /public key/i } ) );
		await user.paste( otherPublicKey );
		await user.click( screen.getByRole( 'button', { name: 'Add DNSKEY' } ) );
		await confirm( user, 'Add DNSKEY' );

		await waitFor( () => expect( refresh.isDone() ).toBe( true ) );
		expect( remove ).toBeDisabled();
		resolve();
		expect( await screen.findByRole( 'button', { name: 'Remove DNSKEY record 2' } ) ).toBeEnabled();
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

	test( 'removes the selected key even if a refresh changes the order', async () => {
		const user = userEvent.setup();
		interceptDomain().reply( 200, domainWithKeys( publicKey, otherPublicKey ) );
		interceptDomain().reply( 200, domainWithKeys( otherPublicKey, publicKey ) );
		interceptDomain().reply( 200, domainWithKeys( otherPublicKey ) );
		const request = mockSetKeys( [ dnskey( 257, otherPublicKey ) ] );

		await renderLoaded( <DomainKeyForm />, { queryClient } );
		await user.click( screen.getByRole( 'button', { name: 'Remove DNSKEY record 1' } ) );
		await act( () => queryClient.refetchQueries( domainQuery( domainName ) ) );
		await waitFor( () =>
			expect( screen.getByLabelText( 'DNSKEY record 1' ) ).toHaveValue(
				`257 3 13 ${ otherPublicKey }`
			)
		);
		await confirm( user, 'Remove DNSKEY' );

		await waitFor( () => expect( request.isDone() ).toBe( true ) );
	} );

	test( 'cancels removal when the selected key disappears during a refresh', async () => {
		const user = userEvent.setup();
		interceptDomain().reply( 200, domainWithKeys( publicKey, otherPublicKey ) );
		interceptDomain().reply( 200, domainWithKeys( otherPublicKey ) );

		await renderLoaded( <DomainKeyForm />, { queryClient } );
		await user.click( screen.getByRole( 'button', { name: 'Remove DNSKEY record 1' } ) );
		expect( screen.getByRole( 'dialog' ) ).toBeVisible();
		await act( () => queryClient.refetchQueries( domainQuery( domainName ) ) );

		await waitFor( () => expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument() );
		expect( screen.getByRole( 'textbox', { name: 'DNSKEY record 1' } ) ).toHaveValue(
			`257 3 13 ${ otherPublicKey }`
		);
	} );

	test( 'turns DNSSEC off when removing the last key', async () => {
		const user = userEvent.setup();
		const request = nock( 'https://public-api.wordpress.com' )
			.delete( `/wpcom/v2/domains/dnssec/${ domainName }/` )
			.reply( 200, { status: 'success' } );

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
