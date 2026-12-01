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

	it( 'renders the label as a link for an http(s) link', () => {
		renderRow( 'https://example.com/' );

		expect( screen.getByRole( 'link', { name: 'example.com' } ) ).toHaveAttribute(
			'href',
			'https://example.com/'
		);
	} );

	it( 'renders the label without a link for a link with another scheme', () => {
		renderRow( 'data:text/html,x' );

		expect( screen.getByText( 'example.com' ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name: 'example.com' } ) ).not.toBeInTheDocument();
	} );
} );
