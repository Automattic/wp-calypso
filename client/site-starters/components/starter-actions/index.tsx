import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import {
	addCustomizationToUrl,
	type StarterCustomization,
} from 'calypso/site-starters/hooks/use-starter-customization';

import './style.scss';

/**
 * Where "Start with this design" leads: signup, carrying the starter and what the visitor set.
 * Nothing reads these yet, since making a site from a starter isn't built.
 */
export function getStartUrl(
	slug: string,
	customization: StarterCustomization,
	locale: string
): string {
	const startUrl = new URL( localizeUrl( 'https://wordpress.com/start', locale ) );
	startUrl.searchParams.set( 'starter', slug );

	return addCustomizationToUrl( startUrl.toString(), customization, 'starter_' );
}

type StarterActionsProps = {
	slug: string;
	customization: StarterCustomization;
	className?: string;
};

export function StarterActions( { slug, customization, className }: StarterActionsProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const locale = useLocale();

	return (
		<Button
			__next40pxDefaultSize
			className={ clsx( 'site-starter-actions__start', className ) }
			variant="primary"
			href={ getStartUrl( slug, customization, locale ) }
			onClick={ () => recordSiteStartersEvent( 'calypso_site_starters_start_click' ) }
		>
			{ __( 'Start with this design' ) }
		</Button>
	);
}
