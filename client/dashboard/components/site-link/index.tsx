import { Link } from '@tanstack/react-router';
import { isDashboardBackport } from '../../utils/is-dashboard-backport';
import { canManageSite } from '../../utils/site-permissions';
import SiteIcon from '../site-icon';
import { addTransientViewPropertiesToQueryParams } from './dashboard-v1-sync';
import type { Site } from '@automattic/api-core';
import type { ComponentProps } from 'react';

function getSiteManagementUrl( site: Site ) {
	if ( canManageSite( site ) ) {
		const path = `/sites/${ site.slug }`;

		if ( isDashboardBackport() ) {
			return addTransientViewPropertiesToQueryParams( path );
		}

		return path;
	}
	return site.options?.admin_url;
}

export function SiteLink( {
	site,
	expanded,
	...props
}: ComponentProps< typeof Link > & { site: Site; expanded?: boolean } ) {
	return (
		<Link
			{ ...props }
			to={ getSiteManagementUrl( site ) }
			disabled={ site.is_deleted }
			style={ {
				width: expanded ? '100%' : 'auto',
				minWidth: 'unset',
				textDecoration: 'none',
				...props.style,
			} }
		/>
	);
}

export function SiteIconLink( props: ComponentProps< typeof SiteIcon > ) {
	return (
		<SiteLink site={ props.site } style={ { flexShrink: 0 } }>
			<SiteIcon { ...props } />
		</SiteLink>
	);
}
