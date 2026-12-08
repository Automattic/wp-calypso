/**
 * Wires a step to the form's one Continue button. The button lives in
 * signup-form.tsx, outside the steps, so it stays the same element from step
 * to step and rides the card's bottom edge as the card changes height. Each
 * step hands it what Continue does and whether it's busy.
 */
import { useEffect } from 'react';
import type { MutableRefObject } from 'react';

export type StepActionProps = {
	submitRef: MutableRefObject< ( () => void ) | null >;
	onBusyChange: ( busy: boolean ) => void;
};

export default function useStepAction(
	{ submitRef, onBusyChange }: StepActionProps,
	submit: () => void,
	isBusy: boolean
) {
	submitRef.current = submit;
	useEffect( () => {
		onBusyChange( isBusy );
	}, [ isBusy, onBusyChange ] );
}
