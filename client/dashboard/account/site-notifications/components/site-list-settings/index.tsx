import { Site } from '@automattic/api-core';
import { sitesQuery } from '@automattic/api-queries';
import { useFuzzySearch } from '@automattic/search';
import { useSuspenseQuery } from '@tanstack/react-query';
import { SearchControl } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useDeferredValue, useState } from 'react';
import { Card, CardBody } from '../../../../components/card';
import { CollapsibleCard } from '../../../../components/collapsible-card';
import { SitePreview } from '../site-preview';
import { SiteSettings } from '../site-settings';

import './style.scss';

export const SiteListSettings = () => {
	const [ search, setSearch ] = useState< string | undefined >();
	const { data: sites } = useSuspenseQuery( {
		...sitesQuery( 'all', { include_a8c_owned: true, site_visibility: 'visible' } ),
	} );

	const deferredSearch = useDeferredValue( search );

	const filteredSites = useFuzzySearch< Site >( {
		data: sites,
		keys: [ 'name', 'URL' ],
		query: deferredSearch,
	} );

	const handleSearchChange = ( value: string | undefined ) => {
		setSearch( value );
	};

	return (
		<Stack direction="column" gap="2xl" className="site-list-settings">
			<SearchControl
				value={ search }
				placeholder={ __( 'Search for a site' ) }
				onChange={ handleSearchChange }
				__nextHasNoMarginBottom
			/>
			<Stack direction="column" gap="lg">
				{ filteredSites.map( ( site: Site ) => (
					<CollapsibleCard key={ site.ID } header={ <SitePreview site={ site } /> }>
						<SiteSettings siteId={ site.ID } className="site-list-settings__site-settings" />
					</CollapsibleCard>
				) ) }
				{ filteredSites.length === 0 && (
					<Card>
						<CardBody>
							{ createInterpolateElement(
								sprintf(
									// translators: %(search)s is the search query
									__( 'No sites found with the search query <strong>%(search)s</strong>.' ),
									{
										search: search ?? '',
									}
								),
								{
									strong: <strong />,
								}
							) }
						</CardBody>
					</Card>
				) }
			</Stack>
		</Stack>
	);
};
