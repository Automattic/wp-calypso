/**
 * Shared state for the signup-v3 detail steps ("About you" and "Your agency"):
 * local form data and per-step validation.
 */
import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import useAgencyDetailsValidation, { DetailsField } from './use-agency-details-validation';
import type { SignupData } from '../lib/signup-data';

export default function useDetailsStep(
	initialData: SignupData,
	requiredFields: DetailsField[],
	onContinue: ( data: SignupData ) => void | Promise< void >
) {
	const [ data, setData ] = useState< SignupData >( initialData );
	const { errors, validate, clearError, isValidating } =
		useAgencyDetailsValidation( requiredFields );
	const [ isContinuing, setIsContinuing ] = useState( false );
	const formRef = useRef< HTMLDivElement >( null );

	const update = < K extends DetailsField >( field: K, value: SignupData[ K ] ) => {
		setData( ( prev ) => ( { ...prev, [ field ]: value } ) );
		clearError( field );
	};

	const onFieldChange =
		( field: DetailsField ) => ( e: ChangeEvent< HTMLInputElement | HTMLSelectElement > ) =>
			update( field, e.target.value as never );

	const handleSubmit = async ( e?: FormEvent ) => {
		e?.preventDefault();
		if ( ! ( await validate( data ) ) ) {
			return;
		}
		setIsContinuing( true );
		try {
			await onContinue( data );
		} finally {
			setIsContinuing( false );
		}
	};

	return {
		data,
		errors,
		update,
		onFieldChange,
		handleSubmit,
		formRef,
		isBusy: isValidating || isContinuing,
	};
}
