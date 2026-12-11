import { domainGlueRecordsQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute, notFound } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { domainGlueRecordsRoute } from '../../route';

export const domainGlueRecordsEditRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Edit glue record' ),
			},
		],
	} ),
	getParentRoute: () => domainGlueRecordsRoute,
	path: 'edit/$nameServer',
	beforeLoad: async ( { params: { domainName, nameServer } } ) => {
		const glueRecordsData = await queryClient.ensureQueryData(
			domainGlueRecordsQuery( domainName )
		);
		const glueRecord = glueRecordsData.find(
			( glueRecord ) => glueRecord.nameserver === nameServer
		);

		if ( ! glueRecord ) {
			throw notFound();
		}
	},
	loader: ( { params: { domainName } } ) =>
		queryClient.ensureQueryData( domainGlueRecordsQuery( domainName ) ),
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-glue-records-edit' )( {
			component: d.default,
		} )
	)
);
