/**
 * @vitest-environment jsdom
 */

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import Snackbars from '../../../../../app/snackbars';
import { render } from '../../../../../test-utils';
import StagingSiteDeleteModal from '../index';
import type { Site } from '@automattic/api-core';

const mockCreateErrorNotice = vi.fn();
const mockCreateSuccessNotice = vi.fn();
const mockNavigate = vi.fn();

vi.mock( '@wordpress/data', () => ( {
	useDispatch: () => ( {
		createErrorNotice: mockCreateErrorNotice,
		createSuccessNotice: mockCreateSuccessNotice,
	} ),
	useSelect: () => [],
	combineReducers: vi.fn( ( reducers ) => reducers ),
	createReduxStore: vi.fn(),
	register: vi.fn(),
	createSelector: vi.fn(),
	keyedReducer: () => () => ( {} ),
} ) );

vi.mock( '@tanstack/react-router', async () => ( {
	...( await vi.importActual< typeof import( '@tanstack/react-router' ) >(
		'@tanstack/react-router'
	) ),
	useNavigate: () => mockNavigate,
} ) );

const createMockSite = ( options = {} ): Site =>
	( {
		ID: 2,
		slug: 'staging-site',
		name: 'Staging Site',
		URL: 'https://staging-site.wordpress.com',
		is_wpcom_staging_site: true,
		capabilities: {
			manage_options: true,
		},
		options: {
			wpcom_production_blog_id: 1,
			...options,
		},
	} ) as Site;

const mockStagingSite = createMockSite();
const mockStagingSiteWithoutProductionId = createMockSite( {
	wpcom_production_blog_id: undefined,
} );

function mockProductionSite() {
	return nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/sites/1' )
		.query( true )
		.reply( 200, {
			ID: 1,
			slug: 'production-site',
			name: 'Production Site',
		} );
}

// The deletion replies once `until` resolves, so a test can check the pending state first.
function mockStagingSiteDelete( status = 200, body: object = {}, until?: Promise< void > ) {
	return nock( 'https://public-api.wordpress.com:443' )
		.delete( '/wpcom/v2/sites/1/staging-site/2' )
		.reply( async () => {
			await until;
			return [ status, body ];
		} );
}

function mockSyncState( status: string ) {
	return nock( 'https://public-api.wordpress.com:443' )
		.get( '/wpcom/v2/sites/1/staging-site/sync-state' )
		.reply( 200, { status } );
}

const getButton = ( name: string ) => screen.getByRole( 'button', { name } );

describe( 'StagingSiteDeleteModal', () => {
	describe( 'Modal Display', () => {
		test( 'renders modal with correct title and content', async () => {
			mockProductionSite();
			render( <StagingSiteDeleteModal site={ mockStagingSite } onClose={ vi.fn() } /> );
			await waitFor( () => expect( getButton( 'Delete staging site' ) ).toBeEnabled() );

			expect( screen.getByRole( 'dialog', { name: 'Delete staging site' } ) ).toBeInTheDocument();
			expect(
				screen.getByText(
					'Are you sure you want to delete this staging site? This action cannot be undone and will permanently remove all staging site content.'
				)
			).toBeInTheDocument();
		} );

		test( 'displays cancel and delete buttons', async () => {
			mockProductionSite();
			render( <StagingSiteDeleteModal site={ mockStagingSite } onClose={ vi.fn() } /> );

			expect( getButton( 'Cancel' ) ).toBeInTheDocument();
			await waitFor( () => expect( getButton( 'Delete staging site' ) ).toBeEnabled() );
		} );

		test( 'returns null when no production site ID is provided', () => {
			mockProductionSite();
			const { container } = render(
				<StagingSiteDeleteModal site={ mockStagingSiteWithoutProductionId } onClose={ vi.fn() } />
			);

			expect( container.firstChild ).toBeNull();
		} );
	} );

	describe( 'User Interactions', () => {
		test( 'calls onClose when cancel button is clicked', async () => {
			const user = userEvent.setup();
			const mockOnClose = vi.fn();
			mockProductionSite();
			render( <StagingSiteDeleteModal site={ mockStagingSite } onClose={ mockOnClose } /> );
			await waitFor( () => expect( getButton( 'Delete staging site' ) ).toBeEnabled() );

			await user.click( getButton( 'Cancel' ) );

			expect( mockOnClose ).toHaveBeenCalledTimes( 1 );
		} );

		test( 'triggers mutation when delete button is clicked', async () => {
			const user = userEvent.setup();
			const scope = mockStagingSiteDelete();
			mockProductionSite();
			render( <StagingSiteDeleteModal site={ mockStagingSite } onClose={ vi.fn() } /> );
			await waitFor( () => expect( getButton( 'Delete staging site' ) ).toBeEnabled() );

			await user.click( getButton( 'Delete staging site' ) );

			expect( scope.isDone() ).toBe( true );
		} );
	} );

	describe( 'Loading State', () => {
		test( 'disables buttons when mutation is pending', async () => {
			const user = userEvent.setup();
			let release!: () => void;
			const released = new Promise< void >( ( resolve ) => {
				release = resolve;
			} );
			mockStagingSiteDelete( 200, {}, released );
			mockProductionSite();
			render( <StagingSiteDeleteModal site={ mockStagingSite } onClose={ vi.fn() } /> );
			await waitFor( () => expect( getButton( 'Delete staging site' ) ).toBeEnabled() );

			await user.click( getButton( 'Delete staging site' ) );

			expect( getButton( 'Cancel' ) ).toBeDisabled();
			expect( getButton( 'Delete staging site' ) ).toBeDisabled();
			release();
		} );
	} );

	describe( 'Error Handling', () => {
		test( 'shows error notice and tracks failure when deletion fails', async () => {
			const user = userEvent.setup();
			mockStagingSiteDelete( 500, { message: 'Network error' } );

			mockProductionSite();
			const { recordTracksEvent } = render(
				<>
					<StagingSiteDeleteModal site={ mockStagingSite } onClose={ vi.fn() } />
					<Snackbars />
				</>
			);
			await waitFor( () => expect( getButton( 'Delete staging site' ) ).toBeEnabled() );

			await user.click( getButton( 'Delete staging site' ) );

			await waitFor( () => {
				expect( mockCreateErrorNotice ).toHaveBeenCalledWith( 'Network error', {
					type: 'snackbar',
				} );
			} );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_hosting_configuration_staging_site_delete_failure'
			);
		} );

		test( 'shows the generic error message when no error message is provided', async () => {
			const user = userEvent.setup();
			mockStagingSiteDelete( 400, { message: '' } );

			mockProductionSite();
			render(
				<>
					<StagingSiteDeleteModal site={ mockStagingSite } onClose={ vi.fn() } />
					<Snackbars />
				</>
			);
			await waitFor( () => expect( getButton( 'Delete staging site' ) ).toBeEnabled() );

			await user.click( getButton( 'Delete staging site' ) );

			await waitFor( () => {
				expect( mockCreateErrorNotice ).toHaveBeenCalledWith(
					'Something went wrong. Please try again.',
					{
						type: 'snackbar',
					}
				);
			} );
		} );
	} );

	describe( 'Sync In Progress Warning', () => {
		test( 'shows warning notice when a sync is in progress', async () => {
			mockProductionSite();
			mockSyncState( 'backing_up' );
			render( <StagingSiteDeleteModal site={ mockStagingSite } onClose={ vi.fn() } /> );

			expect(
				await screen.findByText(
					'A sync is currently in progress. Deleting this staging site will cancel the sync and any unfinished changes will be lost.'
				)
			).toBeVisible();
		} );

		test( 'does not show warning notice when no sync is in progress', async () => {
			mockProductionSite();
			mockSyncState( 'completed' );
			render( <StagingSiteDeleteModal site={ mockStagingSite } onClose={ vi.fn() } /> );
			await waitFor( () => expect( getButton( 'Delete staging site' ) ).toBeEnabled() );

			expect(
				screen.queryByText(
					'A sync is currently in progress. Deleting this staging site will cancel the sync and any unfinished changes will be lost.'
				)
			).not.toBeInTheDocument();
		} );
	} );

	describe( 'Success Handling', () => {
		beforeEach( () => {
			// Mock window.location for navigation tests
			Object.defineProperty( window, 'location', {
				writable: true,
				value: {
					hostname: 'my.localhost',
					pathname: '/sites/test-site',
				},
			} );
		} );

		test( 'shows success notice, closes modal, and navigates on successful deletion', async () => {
			const user = userEvent.setup();
			mockStagingSiteDelete();
			const mockOnClose = vi.fn();
			mockProductionSite();
			const { recordTracksEvent } = render(
				<>
					<StagingSiteDeleteModal site={ mockStagingSite } onClose={ mockOnClose } />
					<Snackbars />
				</>
			);
			await waitFor( () => expect( getButton( 'Delete staging site' ) ).toBeEnabled() );

			await user.click( getButton( 'Delete staging site' ) );

			await waitFor( () => {
				expect( mockCreateSuccessNotice ).toHaveBeenCalledWith(
					'We are deleting your staging site. We will notify you when it is done.',
					{ type: 'snackbar' }
				);
			} );

			expect( mockOnClose ).toHaveBeenCalledTimes( 1 );

			await waitFor( () => {
				expect( mockNavigate ).toHaveBeenCalledWith( {
					to: '/sites/$siteSlug',
					params: { siteSlug: 'production-site' },
				} );
			} );

			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_hosting_configuration_staging_site_delete_success'
			);
		} );
	} );
} );
