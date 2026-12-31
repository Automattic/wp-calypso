import { useI18n } from '@wordpress/react-i18n';
import { useRef, useState, useEffect } from 'react';
import Loading from 'calypso/components/loading';
import { useInterval } from 'calypso/lib/interval/use-interval';
import './style.scss';

// Default estimated time to perform "loading"
const DURATION_IN_MS = 6000;

const useSteps = () => {
	const { __ } = useI18n();

	return useRef< { title: string; duration?: number }[] >( [
		{ title: __( 'Excellent choices. Nearly there!' ) },
		{ title: __( 'Spreading the news' ) },
		{ title: __( 'Folding the letters' ) },
		{ title: __( 'Bringing the news to the letter' ) },
	] );
};

export default function TailoredFlowPreCheckoutScreen() {
	const steps = useSteps();
	const totalSteps = steps.current.length;

	const [ currentStep, setCurrentStep ] = useState( 0 );

	const defaultDuration = DURATION_IN_MS / totalSteps;
	const duration = steps.current[ currentStep ]?.duration || defaultDuration;

	// Force animated progress bar to start at 0
	const [ hasStarted, setHasStarted ] = useState( false );
	useEffect( () => {
		const id = setTimeout( () => setHasStarted( true ), 750 );
		return () => clearTimeout( id );
	}, [] );

	// Temporarily override document styles to prevent scrollbars from showing
	useEffect( () => {
		document.documentElement.classList.add( 'no-scroll' );
		return () => {
			document.documentElement.classList.remove( 'no-scroll' );
		};
	}, [] );
	/**
	 * Completion progress: 0 <= progress <= 100
	 */
	const progress = ! hasStarted
		? /* initial 10% progress */ 10
		: ( ( currentStep + 1 ) * 100 ) / totalSteps;
	const isComplete = progress >= 100;

	useInterval(
		() => setCurrentStep( ( s ) => s + 1 ),
		// Enable the interval when progress is incomplete.
		isComplete ? null : duration
	);

	return <Loading title={ steps.current[ currentStep ]?.title } progress={ progress } />;
}
