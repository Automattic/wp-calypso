import { DomainSubtype } from '@automattic/api-core';
import { domainsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { globe } from '@wordpress/icons';
import useBuildCurrentRouteLink from '../../../app/hooks/use-build-current-route-link';
import Switcher from '../../../components/switcher';
import type { SwitcherProps } from '../../../components/switcher';
import type { Domain, DomainSummary } from '@automattic/api-core';

import './style.scss';

const searchableFields = [
	{
		id: 'name',
		getValue: ( { item }: { item: DomainSummary | Domain } ) => item.domain,
		enableGlobalSearch: true,
	},
];

export default function DomainSwitcher( {
	domain,
	renderToggle,
}: {
	domain: Domain;
	renderToggle?: SwitcherProps< DomainSummary | Domain >[ 'renderToggle' ];
} ) {
	const domains = useQuery( {
		...domainsQuery(),
		select: ( data ) => {
			return data.filter( ( d ) => d.subtype.id !== DomainSubtype.DEFAULT_ADDRESS );
		},
	} ).data;

	const buildCurrentRouteLink = useBuildCurrentRouteLink();

	return (
		<Switcher< DomainSummary | Domain >
			items={ domains }
			value={ domain }
			searchableFields={ searchableFields }
			headerTitle={ __( 'Switch domain' ) }
			getItemUrl={ ( d ) => buildCurrentRouteLink( { params: { domainName: d.domain } } ) }
			renderToggle={ renderToggle }
			renderItem={ ( { item, context } ) => (
				<Switcher.Item
					media={
						context !== 'list' ? (
							<Icon className="domain-icon" icon={ globe } size={ 24 } />
						) : undefined
					}
					title={ item.domain }
				/>
			) }
		/>
	);
}
