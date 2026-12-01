/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import StatsListItem from '../stats-list-item';

vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/lib/analytics/ga', () => ( { gaRecordEvent: vi.fn() } ) );

describe( 'StatsListItem row click', () => {
	let openSpy;

	beforeEach( () => {
		openSpy = vi.spyOn( window, 'open' ).mockImplementation( () => null );
	} );

	afterEach( () => {
		openSpy.mockRestore();
		vi.clearAllMocks();
	} );

	const renderRow = ( link ) =>
		render(
			<StatsListItem moduleName="referrers" data={ { label: 'example.com', value: 1, link } } />
		);

	it( 'opens an http(s) link in a new tab', async () => {
		renderRow( 'https://example.com/' );

		await userEvent.click( screen.getByRole( 'button' ) );

		expect( openSpy ).toHaveBeenCalledWith(
			'https://example.com/',
			'_blank',
			'noopener,noreferrer'
		);
	} );

	it( 'ignores a link with another scheme', async () => {
		renderRow( 'data:text/html,x' );

		await userEvent.click( screen.getByRole( 'button' ) );

		expect( openSpy ).not.toHaveBeenCalled();
	} );
} );
