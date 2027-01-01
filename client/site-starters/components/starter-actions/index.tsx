import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import {
	getAnswerCounts,
	useRecordSiteStartersEvent,
	type StartClickSource,
} from 'calypso/site-starters/hooks/use-record-site-starters-event';

import './style.scss';

function getStartUrl( slug: string, locale: string ): string {
	const startUrl = new URL( localizeUrl( 'https://wordpress.com/start', locale ) );
	startUrl.searchParams.set( 'starter', slug );

	return startUrl.toString();
}

type StarterActionsProps = {
	slug: string;
	source: StartClickSource;
	/** The visitor's answer to each question, blank if skipped, counted on the start click. */
	answers?: string[];
	formId?: string;
	onCustomize?: () => void;
	/** Starts the build here, instead of the form or the signup flow. */
	onStart?: () => void;
	className?: string;
	variant?: 'primary' | 'secondary';
	children?: React.ReactNode;
};

export function StarterActions( {
	slug,
	source,
	answers = [],
	formId,
	onCustomize,
	onStart,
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

	if ( onStart ) {
		return (
			<Button
				{ ...props }
				// A submit button, so Enter in the form's text field clicks it instead of posting the
				// form to the setup flow.
				type="submit"
				form={ formId }
				onClick={ ( event: React.MouseEvent ) => {
					event.preventDefault();
					// The form still checks its required fields first.
					const form = formId ? document.getElementById( formId ) : null;
					if ( form instanceof HTMLFormElement && ! form.reportValidity() ) {
						return;
					}
					// The form's own submit records this, but a build started here never submits it.
					recordSiteStartersEvent( 'calypso_site_starters_start_click', {
						source,
						...getAnswerCounts( answers ),
					} );
					onStart();
				} }
			/>
		);
	}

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
					...getAnswerCounts( answers ),
				} )
			}
		/>
	);
}
