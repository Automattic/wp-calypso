import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';

import './style.scss';

/**
 * Where "Start with this design" leads: signup, carrying the starter. Nothing reads it yet, since
 * making a site from a starter isn't built.
 */
function getStartUrl( slug: string, locale: string ): string {
	const startUrl = new URL( localizeUrl( 'https://wordpress.com/start', locale ) );
	startUrl.searchParams.set( 'starter', slug );

	return startUrl.toString();
}

type StarterActionsProps = {
	slug: string;
	className?: string;
	children?: React.ReactNode;
};

export function StarterActions( { slug, className, children }: StarterActionsProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const locale = useLocale();

	return (
		<Button
			__next40pxDefaultSize
			className={ clsx( 'site-starter-actions__start', className ) }
			variant="primary"
			href={ getStartUrl( slug, locale ) }
			onClick={ () => recordSiteStartersEvent( 'calypso_site_starters_start_click' ) }
		>
			{ children ?? __( 'Start with this design' ) }
		</Button>
	);
}
