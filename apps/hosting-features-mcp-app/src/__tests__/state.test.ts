import { describe, expect, it } from 'vitest';
import { getPhase, getPreview, readToolData, shouldPoll, updateActivationData } from '../state';

describe( 'hosting features MCP App state', () => {
	it( 'turns the review result into a site preview without exposing its ID', () => {
		const data = updateActivationData(
			readToolData( {
				structuredContent: {
					site_id: 42,
					current_address: 'old.example',
					resulting_address: 'new.example',
					old_address_redirects: true,
					eligible: true,
					state: 'not_started',
					warnings: { address: [ { message: 'The address changes.' } ] },
				},
			} )
		);

		expect( getPhase( data, false, false, 0 ) ).toBe( 'review' );
		expect( getPreview( data ) ).toEqual( {
			currentAddress: 'old.example',
			resultingAddress: 'new.example',
			oldAddressRedirects: true,
			prerequisites: [],
			warnings: [ 'The address changes.' ],
		} );
	} );

	it( 'continues polling until hosting features are actually available', () => {
		const transferring = updateActivationData( {
			site_id: 42,
			transfer_id: 123,
			state: 'in_progress',
			eligible: false,
		} );
		const transferred = updateActivationData(
			{ state: 'completed', plugin_install_available: false },
			transferring
		);
		const ready = updateActivationData( { plugin_install_available: true }, transferred );

		expect( transferring.transferId ).toBe( '123' );
		expect( getPhase( transferred, false, false, 1 ) ).toBe( 'activating' );
		expect( shouldPoll( transferred, 1 ) ).toBe( true );
		expect( getPhase( ready, false, false, 0 ) ).toBe( 'activated' );
		expect( shouldPoll( ready, 0 ) ).toBe( false );
	} );

	it( 'rejects an error result instead of treating it as a review', () => {
		expect( () => readToolData( { isError: true, content: [] } ) ).toThrow(
			'The site request could not be completed'
		);
	} );
} );
