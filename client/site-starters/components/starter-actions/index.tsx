import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import {
	getAnswerCounts,
	useRecordSiteStartersEvent,
	type StartClickSource,
} from 'calypso/site-starters/hooks/use-record-site-starters-event';
import type { StarterAnswer } from 'calypso/site-starters/components/starter-prompt';

import './style.scss';

function getStartUrl( slug: string, locale: string ): string {
	const startUrl = new URL( localizeUrl( 'https://wordpress.com/start', locale ) );
	startUrl.searchParams.set( 'starter', slug );

	return startUrl.toString();
}

type StarterActionsProps = {
	slug: string;
	source: StartClickSource;
	/** The visitor's answers so far, counted on the start click. */
	answered?: StarterAnswer[];
	formId?: string;
	onCustomize?: () => void;
	className?: string;
	variant?: 'primary' | 'secondary';
	children?: React.ReactNode;
};

export function StarterActions( {
	slug,
	source,
	answered = [],
	formId,
	onCustomize,
	className,
	variant = 'primary',
	children,
}: StarterActionsProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const locale = useLocale();
	const props = {
		__next40pxDefaultSize: true,
		className: clsx( 'site-starter-actions__start', className ),
		variant,
		children: children ?? __( 'Start with this design' ),
	};

	if ( formId ) {
		return <Button { ...props } type="submit" form={ formId } />;
	}

	if ( onCustomize ) {
		return <Button { ...props } onClick={ onCustomize } />;
	}

	return (
		<Button
			{ ...props }
			href={ getStartUrl( slug, locale ) }
			onClick={ () =>
				recordSiteStartersEvent( 'calypso_site_starters_start_click', {
					source,
					...getAnswerCounts( answered.map( ( { answer } ) => answer ) ),
				} )
			}
		/>
	);
}
