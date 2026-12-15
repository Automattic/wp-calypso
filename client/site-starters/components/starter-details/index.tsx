import { siteStarterQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import DocumentHead from 'calypso/components/data/document-head';
import { useSiteStartersContext } from 'calypso/site-starters/context';
import { getCategoryPath, getStartersPath } from 'calypso/site-starters/paths';

export function SiteStarterDetails() {
	const { locale, slug = '' } = useSiteStartersContext();
	const { data: starter } = useQuery( siteStarterQuery( locale, slug ) );

	if ( ! starter ) {
		return null;
	}

	return (
		<div className="site-starter-details">
			<DocumentHead title={ starter.title } />

			<a href={ getStartersPath() }>{ __( 'Starters' ) }</a>

			<h1>{ starter.title }</h1>
			<p>{ starter.excerpt }</p>

			<ul>
				{ starter.categories.map( ( { slug: categorySlug, name } ) => (
					<li key={ categorySlug }>
						<a href={ getCategoryPath( categorySlug ) }>{ name }</a>
					</li>
				) ) }
			</ul>

			{ starter.preview_url && (
				<a href={ starter.preview_url } target="_blank" rel="noopener noreferrer">
					{ __( 'Preview' ) }
				</a>
			) }
		</div>
	);
}
