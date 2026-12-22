import { useEvent } from '@wordpress/compose';
import { removeQueryArgs } from '@wordpress/url';
import { useEffect, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { consumeLaunchCelebration, subscribeToLaunchCelebrations } from '../../celebration-request';
import SiteLaunchModal from '../site-launch-modal';
import type { Site } from '@automattic/api-core';

interface SiteLaunchCelebrationModalProps {
	site: Pick< Site, 'ID' | 'slug' | 'URL' | 'launch_status' > &
		Partial< Pick< Site, 'name' > > & {
			plan?: Pick< Required< Site >[ 'plan' ], 'is_free' | 'product_slug' >;
		};
	onOpen?(): void;
	onClose?(): void;
}

export default function SiteLaunchCelebrationModal( {
	site,
	onOpen: externalOnOpen,
	onClose,
}: SiteLaunchCelebrationModalProps ) {
	const [ isOpen, setIsOpen ] = useState( false );
	const [ isLaunchedInPlace, setIsLaunchedInPlace ] = useState( false );
	const { recordTracksEvent } = useAnalytics();

	const onOpen = useEvent( () => {
		externalOnOpen?.();
		setIsOpen( true );

		// Track the modal view
		recordTracksEvent( 'calypso_launchpad_celebration_modal_view', {
			product_slug: site?.plan?.product_slug,
		} );
	} );

	// A launch from the redirect flows lands here with `celebrateLaunch` in the URL.
	useEffect( () => {
		const hasCelebrateLaunch = new URLSearchParams( window.location.search ).has(
			'celebrateLaunch'
		);
		const isSiteLaunched = site.launch_status === 'launched' || site.launch_status === false;

		if ( isSiteLaunched && hasCelebrateLaunch ) {
			onOpen();
		}
	}, [ site.launch_status, onOpen ] );

	// A launch on this page asks for the modal once the launch request has succeeded. The check
	// also runs on mount, for a launch that finished before this modal loaded.
	useEffect( () => {
		const celebrate = () => {
			if ( consumeLaunchCelebration( site.ID ) ) {
				setIsLaunchedInPlace( true );
				onOpen();
			}
		};
		celebrate();
		return subscribeToLaunchCelebrations( celebrate );
	}, [ site.ID, onOpen ] );

	const handleClose = () => {
		setIsOpen( false );
		onClose?.();

		// Remove the celebrateLaunch URL param without reloading the page
		window.history.replaceState(
			null,
			'',
			removeQueryArgs( window.location.href, 'celebrateLaunch' )
		);
	};

	return (
		<SiteLaunchModal
			variant="celebration"
			site={ site }
			isOpen={ isOpen }
			hasCurrentDomains={ isLaunchedInPlace }
			onClose={ handleClose }
		/>
	);
}
