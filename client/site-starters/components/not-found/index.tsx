import { __ } from '@wordpress/i18n';
import DocumentHead from 'calypso/components/data/document-head';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { getStartersPath } from 'calypso/site-starters/paths';

import './style.scss';

export function SiteStartersNotFound() {
	return (
		<div className="site-starters-not-found">
			<DocumentHead title={ __( 'Starter not found' ) } />

			<h1>{ __( 'Starter not found' ) }</h1>
			<p>{ __( 'This starter may have moved, or it no longer exists.' ) }</p>
			<LocalizedLink href={ getStartersPath( false ) }>
				{ __( 'Browse all starters' ) }
			</LocalizedLink>
		</div>
	);
}
