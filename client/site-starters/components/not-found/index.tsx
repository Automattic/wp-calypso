import { __ } from '@wordpress/i18n';
import DocumentHead from 'calypso/components/data/document-head';
import { getStartersPath } from 'calypso/site-starters/paths';

export function SiteStartersNotFound() {
	return (
		<div className="site-starters-not-found">
			<DocumentHead title={ __( 'Starter not found' ) } />

			<h1>{ __( 'Starter not found' ) }</h1>
			<a href={ getStartersPath() }>{ __( 'Browse all starters' ) }</a>
		</div>
	);
}
