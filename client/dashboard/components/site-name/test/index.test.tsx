/**
 * @vitest-environment jsdom
 */
import nock from 'nock';
import { render } from '../../../test-utils';
import { Name } from '../index';
import type { Site } from '@automattic/api-core';

describe( '<Name>', () => {
	beforeEach( () => {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/sites/1' )
			.query( true )
			.reply( 200, { ID: 1 } );
	} );

	test( 'for migrated sites with a "migration-pending" status, it renders "Migration pending"', () => {
		const site = {
			ID: 1,
			name: 'name',
			site_migration: {
				migration_status: 'migration-pending-difm',
			},
		} as Site;
		const { container } = render( <Name site={ site } value={ site.name } /> );
		expect( container ).toHaveTextContent( 'Migration pending' );
	} );

	test( 'for migrated sites with a "migration-started" status, it renders "Migration started"', () => {
		const site = {
			ID: 1,
			name: 'name',
			slug: 'test.wordpress.com',
			site_migration: {
				migration_status: 'migration-started-difm',
			},
		} as Site;
		const { container } = render( <Name site={ site } value={ site.name } /> );
		expect( container ).toHaveTextContent( 'Migration started' );
	} );

	test( 'for migrated sites with a "migration-in-progress" status, it renders "Migration started"', () => {
		const site = {
			ID: 1,
			name: 'name',
			slug: 'test.wordpress.com',
			site_migration: {
				migration_status: 'migration-in-progress',
			},
		} as Site;
		const { container } = render( <Name site={ site } value={ site.name } /> );
		expect( container ).toHaveTextContent( 'Migration started' );
	} );

	test( 'for deleted sites, it renders "Deleted"', () => {
		const site = {
			ID: 1,
			name: 'name',
			site_migration: {},
			is_deleted: true,
		} as Site;
		const { container } = render( <Name site={ site } value={ site.name } /> );
		expect( container ).toHaveTextContent( 'Deleted' );
	} );

	test( 'for deleted sites, the name is cut with an ellipsis like any other name', () => {
		const site = {
			ID: 1,
			name: 'A very long name for a deleted site',
			site_migration: {},
			is_deleted: true,
		} as Site;
		const { getByText } = render( <Name site={ site } value={ site.name } /> );
		expect( getByText( site.name ) ).toHaveStyle( {
			overflowX: 'hidden',
			textOverflow: 'ellipsis',
			whiteSpace: 'nowrap',
		} );
	} );

	test( 'for sites still being built via DIFM, it renders "Express service"', () => {
		const site = {
			ID: 1,
			name: 'name',
			site_migration: {},
			options: { is_difm_lite_in_progress: true },
		} as Site;
		const { container } = render( <Name site={ site } value={ site.name } /> );
		expect( container ).toHaveTextContent( 'Express service' );
	} );

	test( 'for Atomic sites, it renders "Atomic" when the Atomic badge is requested', () => {
		const site = {
			ID: 1,
			name: 'name',
			site_migration: {},
			is_wpcom_atomic: true,
			is_wpcom_staging_site: true,
		} as Site;
		const { container } = render( <Name site={ site } value={ site.name } showAtomicBadge /> );
		expect( container ).toHaveTextContent( 'Staging' );
		expect( container ).toHaveTextContent( 'Atomic' );
	} );

	test( 'for Atomic sites, it does not render "Atomic" by default', () => {
		const site = {
			ID: 1,
			name: 'name',
			site_migration: {},
			is_wpcom_atomic: true,
		} as Site;
		const { container } = render( <Name site={ site } value={ site.name } /> );
		expect( container ).not.toHaveTextContent( 'Atomic' );
	} );

	test( 'for non-Atomic sites, it does not render "Atomic"', () => {
		const site = {
			ID: 1,
			name: 'name',
			site_migration: {},
			is_wpcom_atomic: false,
		} as Site;
		const { container } = render( <Name site={ site } value={ site.name } showAtomicBadge /> );
		expect( container ).not.toHaveTextContent( 'Atomic' );
	} );
} );
