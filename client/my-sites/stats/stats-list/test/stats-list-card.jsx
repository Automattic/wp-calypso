/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { gaRecordEvent } from 'calypso/lib/analytics/ga';
import StatsListCard from '../stats-list-card';

vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/lib/analytics/ga', () => ( { gaRecordEvent: vi.fn() } ) );

describe( 'StatsListCard row click', () => {
	let openSpy;

	beforeEach( () => {
		openSpy = vi.spyOn( window, 'open' ).mockImplementation( () => null );
	} );

	afterEach( () => {
		openSpy.mockRestore();
		vi.clearAllMocks();
	} );

	const renderRow = ( row ) =>
		render(
			<StatsListCard
				moduleType="referrers"
				title="Referrers"
				data={ [ { label: 'example.com', value: 1, ...row } ] }
			/>
		);

	it( 'opens an http(s) link in a new tab', async () => {
		renderRow( { link: 'https://example.com/' } );

		await userEvent.click( screen.getByText( 'example.com' ) );

		expect( openSpy ).toHaveBeenCalledWith(
			'https://example.com/',
			'_blank',
			'noopener,noreferrer'
		);
	} );

	it( 'ignores a link with another scheme', async () => {
		renderRow( { link: 'data:text/html,x' } );

		await userEvent.click( screen.getByText( 'example.com' ) );

		expect( openSpy ).not.toHaveBeenCalled();
		expect( gaRecordEvent ).not.toHaveBeenCalled();
	} );

	it( 'routes an in-app page path through the router', async () => {
		renderRow( { page: '/stats/post/1/example.com' } );

		await userEvent.click( screen.getByText( 'example.com' ) );

		expect( page ).toHaveBeenCalledWith( '/stats/post/1/example.com' );
	} );

	it( 'ignores an absolute page URL with another scheme', async () => {
		renderRow( { page: 'data:text/html,x' } );

		await userEvent.click( screen.getByText( 'example.com' ) );

		expect( page ).not.toHaveBeenCalled();
		expect( gaRecordEvent ).not.toHaveBeenCalled();
	} );
} );
