import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { agencyRoute } from '../route';

// `/migrations` – migration commissions
export const migrationsRoute = createRoute( {
	staticData: { requiresAgencyCapability: 'a4a_read_migrations' },
	head: () => ( { meta: [ { title: __( 'Migrations' ) } ] } ),
	getParentRoute: () => agencyRoute,
	path: 'migrations',
} ).lazy( () =>
	import( '.' ).then( ( d ) => createLazyRoute( 'migrations' )( { component: d.default } ) )
);
