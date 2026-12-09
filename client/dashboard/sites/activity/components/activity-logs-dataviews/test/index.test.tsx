/**
 * @vitest-environment jsdom
 */

import '@testing-library/jest-dom';
import { HostingFeatures } from '@automattic/api-core';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import SiteActivityLogsDataViews from '..';
import { render } from '../../../../../test-utils';
import type { Site } from '@automattic/api-core';
import type { DeepPartial } from 'utility-types';

const mockNavigate = vi.fn();
const API_BASE = 'https://public-api.wordpress.com';
const mockSiteId = 123;

vi.mock( '@wordpress/data', () => ( {
	useDispatch: () => ( {
		createSuccessNotice: vi.fn(),
		createErrorNotice: vi.fn(),
	} ),
	useRegistry: () => ( {} ),
	combineReducers: vi.fn(),
	createReduxStore: vi.fn(),
	register: vi.fn(),
	createSelector: vi.fn( ( selector ) => selector ),
	store: vi.fn(),
	select: vi.fn(),
	dispatch: vi.fn(),
} ) );

vi.mock( '@tanstack/react-router', async () => ( {
	...( await vi.importActual< typeof import( '@tanstack/react-router' ) >(
		'@tanstack/react-router'
	) ),
	useRouter: () => ( {
		navigate: mockNavigate,
		getMatchedRoutes: () => [ [] ],
		state: {
			location: {
				pathname: '/',
				search: '',
				hash: '',
				href: '/',
			},
			matches: [],
		},
	} ),
} ) );

const mockSite: DeepPartial< Site > = {
	ID: mockSiteId,
	slug: 'test-site',
	options: { admin_url: 'https://testsite-slug/wp-admin/' },
};

const mockSiteWithBackups: DeepPartial< Site > = {
	...mockSite,
	plan: { features: { active: [ HostingFeatures.BACKUPS_SELF_SERVE ] } },
};

const mockActivityLogsData = {
	activityLogs: [
		{
			summary: 'Plugin updated',
			content: {
				text: 'Jetpack 15.1',
				ranges: [
					{
						type: 'plugin',
						indices: [ 0, 12 ],
						id: '2',
						parent: null,
						slug: 'jetpack',
						version: '15.1',
						site_slug: 'testsite-slug',
					},
				],
			},
			name: 'plugin__updated',
			actor: {
				type: 'Person',
				name: 'Server',
				external_user_id: -1,
				wpcom_user_id: -1,
				icon: {
					type: 'Image',
					url: 'https://secure.gravatar.com/avatar/bb916f3b04845914b0ab60201e5e440bbf6fa99465af2f0beccec7a52e234559?s=96&d=identicon&r=g',
					width: 96,
					height: 96,
				},
				role: '',
			},
			type: 'Update',
			published: '2025-10-09T15:36:47.531+00:00',
			generator: {
				jetpack_version: 15.1,
				blog_id: 999999999999,
			},
			is_rewindable: false,
			rewind_id: '12345678990.123',
			base_rewind_id: null,
			rewind_step_count: 0,
			gridicon: 'plugins',
			status: 'success',
			activity_id: 'test-123456789',
			items: [
				{
					type: 'Plugin',
					name: 'Jetpack',
					object_version: '15.1',
					object_slug: 'jetpack/jetpack.php',
					object_previous_version: '15.0.2',
				},
			],
			totalItems: 1,
			is_discarded: false,
		},
		{
			activity_id: 'activity-1',
			is_rewindable: true,
			rewind_id: 'rewind-123',
			summary: 'Backup completed',
			published: '2023-01-01T12:00:00Z.531+00:00',
			content: { text: 'Backup content' },
			actor: { name: 'System' },
		},
	],
	totalItems: 2,
	totalPages: 1,
};

function renderActivityLogsDataViews(
	{
		activityLogs,
		backups = [],
		site = mockSite,
	}: { activityLogs: unknown[]; backups?: unknown[]; site?: DeepPartial< Site > } = {
		activityLogs: mockActivityLogsData.activityLogs,
	}
) {
	nock( API_BASE )
		.get( `/wpcom/v3/sites/${ mockSiteId }/rewind/backups` )
		.query( true )
		.reply( 200, { backups, totalPages: 1 } );
	nock( API_BASE )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: {} } );
	nock( API_BASE )
		.get( `/wpcom/v2/sites/${ mockSiteId }/activity/count/group` )
		.query( true )
		.reply( 200, { groups: {} } );
	nock( API_BASE )
		.get( `/wpcom/v2/sites/${ mockSiteId }/activity` )
		.query( true )
		.reply( 200, {
			current: {
				orderedItems: activityLogs,
			},
			totalItems: activityLogs.length,
			totalPages: activityLogs.length ? 1 : 0,
		} );

	return render(
		<SiteActivityLogsDataViews
			gmtOffset={ -8 }
			timezoneString="America/Los_Angeles"
			site={ site as Site }
			dateRange={ { start: new Date(), end: new Date() } }
			autoRefresh={ false }
			setAutoRefresh={ vi.fn() }
			logType="activity"
			hasActivityLogsAccess
		/>
	);
}

test( 'links a backup row to its backup detail page', async () => {
	const user = userEvent.setup();
	const { recordTracksEvent } = renderActivityLogsDataViews();

	await waitFor(
		() => {
			expect( screen.getByText( 'Backup completed' ) ).toBeInTheDocument();
		},
		{ timeout: 5000 }
	);

	const backupLink = screen.getByRole( 'link', { name: /Manage backup/i } );
	expect( backupLink ).toHaveAttribute( 'href', '/sites/test-site/backups/rewind-123' );

	await user.click( backupLink );

	expect( recordTracksEvent ).toHaveBeenCalledWith(
		'calypso_dashboard_sites_logs_activity_restore_point_click',
		{ activity_id: 'activity-1', rewind_id: 'rewind-123', site_id: mockSiteId }
	);
} );

test( 'shows the empty state describing the date range when there are no activities', async () => {
	renderActivityLogsDataViews( { activityLogs: [] } );

	expect( await screen.findByText( 'No results' ) ).toBeInTheDocument();
	expect( screen.getByText( /No activity was logged between/ ) ).toBeInTheDocument();
} );

test( 'data is properly displayed', async () => {
	renderActivityLogsDataViews();

	await waitFor(
		() => {
			expect( screen.getByText( 'Backup completed' ) ).toBeInTheDocument();
		},
		{ timeout: 5000 }
	);

	expect( screen.getByText( 'Plugin updated' ) ).toBeInTheDocument();

	// plugin update date formatting
	expect( screen.getByText( 'Oct 9, 2025 at 8:36 AM' ) ).toBeInTheDocument();

	// actor
	expect( screen.getByText( 'Server' ) ).toBeInTheDocument();

	// actor avatar for server should be the icon, not the gravatar image
	expect( screen.getByText( 'Server' ).previousSibling ).toHaveClass(
		'site-activity-logs__actor-icon-server'
	);

	// check the link
	expect(
		screen.getByRole( 'link', { name: 'Jetpack 15.1 (opens in a new tab)' } )
	).toHaveAttribute( 'href', 'https://testsite-slug/wp-admin/plugins.php?s=jetpack' );
} );

test( 'links a published post to its wp-admin editor', async () => {
	renderActivityLogsDataViews( {
		activityLogs: [
			{
				activity_id: 'activity-2',
				name: 'post__published',
				summary: 'Post published',
				published: '2023-01-01T12:00:00Z.531+00:00',
				content: { text: 'Hello world' },
				object: { type: 'Article', name: 'Hello world', object_id: 10 },
				actor: { name: 'Jane Doe' },
			},
		],
	} );

	expect(
		await screen.findByRole( 'link', { name: 'Hello world (opens in a new tab)' } )
	).toHaveAttribute( 'href', 'https://testsite-slug/wp-admin/post.php?post=10&action=edit' );
} );

test( 'marks a backup known to contain threats', async () => {
	renderActivityLogsDataViews( {
		site: mockSiteWithBackups,
		activityLogs: [
			{
				...mockActivityLogsData.activityLogs[ 1 ],
				name: 'rewind__backup_complete_full',
				rewind_id: '1792244435.274',
				summary: 'Backup and scan complete',
			},
			{
				...mockActivityLogsData.activityLogs[ 1 ],
				activity_id: 'activity-2',
				name: 'rewind__complete',
				rewind_id: '1792244500.1',
				summary: 'Restore complete',
			},
			mockActivityLogsData.activityLogs[ 0 ],
		],
		backups: [
			{
				object: {
					backup_period: '1792244301',
					known_threats: {
						malware: 3,
						database: 0,
						vulnerable: 1,
						ignored: 0,
						flagged: 3,
						fixed: 3,
					},
				},
			},
		],
	} );

	expect( await screen.findByText( 'Backup and scan complete' ) ).toBeInTheDocument();
	const badges = await screen.findAllByText( /Known threats/ );
	expect( badges ).toHaveLength( 1 );
	// `sprintf` is mocked, so the count stays a placeholder.
	const warning =
		/This backup contains .+ known security threats and may restore malware on your site\./;
	expect( badges[ 0 ].parentElement ).toHaveTextContent( warning );
	expect( badges[ 0 ] ).not.toHaveAttribute( 'title' );
	// A badge isn't interactive, so no tooltip: screen readers get the warning as hidden text.
	await userEvent.hover( badges[ 0 ] );
	expect( screen.queryByRole( 'tooltip' ) ).not.toBeInTheDocument();
} );

test( "doesn't look up known threats for a site without backups", async () => {
	renderActivityLogsDataViews();

	expect( await screen.findByText( 'Backup completed' ) ).toBeInTheDocument();
	expect( nock.pendingMocks() ).toContainEqual( expect.stringContaining( '/rewind/backups' ) );
	expect( screen.queryByText( /Known threats/ ) ).not.toBeInTheDocument();
} );
