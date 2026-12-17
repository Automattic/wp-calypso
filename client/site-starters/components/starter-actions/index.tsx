import { Button } from '@wordpress/components';
import clsx from 'clsx';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';

import './style.scss';

type StarterActionsProps = {
	href: string;
	className?: string;
	children: React.ReactNode;
};

export function StarterActions( { href, className, children }: StarterActionsProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();

	return (
		<Button
			__next40pxDefaultSize
			className={ clsx( 'site-starter-actions__start', className ) }
			variant="primary"
			href={ href }
			onClick={ () => recordSiteStartersEvent( 'calypso_site_starters_start_click' ) }
		>
			{ children }
		</Button>
	);
}
