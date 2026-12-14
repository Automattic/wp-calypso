import { siteStartersQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import DocumentHead from 'calypso/components/data/document-head';
import { useSiteStartersContext } from 'calypso/site-starters/context';
import { getCategoryPath, getStarterPath, getStartersPath } from 'calypso/site-starters/paths';

export function SiteStartersDirectory() {
	const { locale, category } = useSiteStartersContext();
	const { data } = useQuery( siteStartersQuery( locale, category ) );

	const starters = data?.starters ?? [];
	const categories = data?.categories ?? [];
	const currentCategory = categories.find( ( { slug } ) => slug === category );

	return (
		<div className="site-starters-directory">
			<DocumentHead title={ __( 'Starters' ) } />

			<h1>{ __( 'Starters' ) }</h1>

			{ currentCategory && <h2>{ currentCategory.name }</h2> }

			<nav aria-label={ __( 'Starter categories' ) }>
				<ul>
					<li>
						<a href={ getStartersPath() }>{ __( 'All' ) }</a>
					</li>
					{ categories.map( ( { slug, name, count } ) => (
						<li key={ slug }>
							<a href={ getCategoryPath( slug ) } aria-current={ slug === category || undefined }>
								{ name }
							</a>{ ' ' }
							({ count })
						</li>
					) ) }
				</ul>
			</nav>

			<ul>
				{ starters.map( ( { slug, title, excerpt } ) => (
					<li key={ slug }>
						<a href={ getStarterPath( slug ) }>{ title }</a>
						<p>{ excerpt }</p>
					</li>
				) ) }
			</ul>
		</div>
	);
}
