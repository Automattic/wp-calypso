import { jetpackTestConnectionQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { __experimentalHStack as HStack } from '@wordpress/components';
import { useResizeObserver } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { Badge, Link as UILink } from '@wordpress/ui';
import { useInView } from 'react-intersection-observer';
import { titleFieldTextOverflowStyles } from '../../../sites/site-fields';
import SitePreview from '../../../sites/site-preview/components/site-preview';
import { getSiteVisibility, getVisibilityLabels } from '../../../sites/visibility/utils';
import AgencySiteIcon from '../site-icon';
import { getDisplayUrl, getSiteName, getSiteUrl } from './site-data';
import type { AgencySite, Site } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

export function getSiteIconField( viewType?: string ): Field< AgencySite > {
	const isGrid = viewType === 'grid';
	return {
		id: 'site_icon',
		label: __( 'Site icon' ),
		enableSorting: false,
		render: ( { item } ) =>
			isGrid ? (
				<HStack alignment="center" justify="center" style={ { width: '100%', height: '100%' } }>
					<AgencySiteIcon site={ item } size={ 64 } />
				</HStack>
			) : (
				<AgencySiteIcon site={ item } size={ 48 } />
			),
	};
}

export function getSiteNameField(
	onSiteClick?: ( site: AgencySite ) => void
): Field< AgencySite > {
	return {
		id: 'name',
		label: __( 'Site' ),
		enableHiding: false,
		// The agency endpoint only sorts by URL.
		enableSorting: false,
		enableGlobalSearch: true,
		getValue: ( { item } ) => getSiteName( item ),
		render: ( { item } ) => <Name site={ item } onSiteClick={ onSiteClick } />,
	};
}

// Asks WordPress.com to test the Jetpack connection. A failed site fetch is not
// enough: it also fails when the site turns off its JSON API or the user is not
// a member of the site.
function useIsAgencySiteUnreachable( site: AgencySite, isInView: boolean ): boolean {
	const { data } = useQuery( {
		...jetpackTestConnectionQuery( site.blog_id, !! site.is_connection_healthy ),
		staleTime: 1000 * 60,
		enabled: ! site.is_simple && isInView,
	} );

	return data?.connected === false;
}

function Name( {
	site,
	onSiteClick,
}: {
	site: AgencySite;
	onSiteClick?: ( site: AgencySite ) => void;
} ) {
	const { ref, inView } = useInView( { triggerOnce: true, fallbackInView: true } );
	const isUnreachable = useIsAgencySiteUnreachable( site, inView );

	return (
		<HStack ref={ ref } justify="flex-start" alignment="center" spacing={ 1 } expanded={ false }>
			<Link
				to="/sites/$siteSlug"
				params={ { siteSlug: site.url } }
				style={ { color: 'inherit', textDecoration: 'none', ...titleFieldTextOverflowStyles } }
				onClick={ () => onSiteClick?.( site ) }
			>
				{ getSiteName( site ) }
			</Link>
			{ site.a4a_is_dev_site && (
				<span style={ { flexShrink: 0 } }>
					<Badge intent="draft">{ __( 'Development' ) }</Badge>
				</span>
			) }
			{ isUnreachable && (
				<span style={ { flexShrink: 0 } }>
					<Badge intent="high">{ __( 'Unreachable' ) }</Badge>
				</span>
			) }
		</HStack>
	);
}

export function getSiteUrlField(): Field< AgencySite > {
	return {
		id: 'URL',
		label: __( 'URL' ),
		enableSorting: true,
		enableGlobalSearch: true,
		getValue: ( { item } ) => getDisplayUrl( item ),
		render: ( { item } ) => (
			<UILink
				openInNewTab
				className="dataviews-url-field"
				style={ titleFieldTextOverflowStyles }
				href={ getSiteUrl( item ) }
			>
				{ getDisplayUrl( item ) }
			</UILink>
		),
	};
}

function Preview( { site }: { site: AgencySite } ) {
	const [ resizeListener, { width } ] = useResizeObserver();
	return (
		<div
			style={ {
				display: 'block',
				height: '100%',
				width: '100%',
				borderRadius: 'inherit',
				overflow: 'hidden',
			} }
		>
			{ resizeListener }
			{ width && (
				<SitePreview
					url={ getSiteUrl( site ).replace( /\/$/, '' ) }
					scale={ width / 1200 }
					height={ 1200 }
				/>
			) }
		</div>
	);
}

export function getPreviewField(): Field< AgencySite > {
	return {
		id: 'preview',
		label: __( 'Preview' ),
		render: ( { item } ) => <Preview site={ item } />,
		enableHiding: false,
		enableSorting: false,
	};
}

// The WordPress.com "Finish setup" nag also shows for public and Pressable
// agency sites, so agency rows only show the label.
export function withoutLaunchNag( field: Field< Site > ): Field< Site > {
	return {
		...field,
		render: ( { item } ) => <>{ getVisibilityLabels()[ getSiteVisibility( item ) ] }</>,
	};
}
