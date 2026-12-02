import { HostingFeaturesActivationCard } from '@automattic/agents-manager/hosting-features-activation-card';
import { createRoot, useEffect, useState } from '@wordpress/element';
import { HostingActivationController } from './controller';
import '@wordpress/components/build-style/style.css';
import './style.scss';

const controller = new HostingActivationController();

function HostingFeaturesApp() {
	const [ view, setView ] = useState( controller.snapshot() );

	useEffect( () => {
		const unsubscribe = controller.subscribe( () => setView( controller.snapshot() ) );
		setView( controller.snapshot() );
		return unsubscribe;
	}, [] );

	return (
		<HostingFeaturesActivationCard
			{ ...view }
			onActivate={ ( addresses ) => void controller.activate( addresses ) }
		/>
	);
}

const container = document.getElementById( 'hosting-features-app' );
if ( ! container ) {
	throw new Error( 'Hosting features app mount point is missing.' );
}
createRoot( container ).render( <HostingFeaturesApp /> );

const onVisibilityChange = () => controller.resume();
document.addEventListener( 'visibilitychange', onVisibilityChange );
window.addEventListener( 'pagehide', ( event ) => {
	if ( event.persisted ) {
		return;
	}
	document.removeEventListener( 'visibilitychange', onVisibilityChange );
	controller.dispose();
} );
void controller.connect();
