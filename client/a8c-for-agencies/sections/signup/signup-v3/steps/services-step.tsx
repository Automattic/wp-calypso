/**
 * Step 3 of signup-v3: what the agency does. The services it offers, the
 * Automattic products it already uses with clients, and how it uses AI.
 */
import { CheckboxControl, RadioControl } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import Form from 'calypso/a8c-for-agencies/components/form';
import FormField from 'calypso/a8c-for-agencies/components/form/field';
import AutoGrowTextarea from '../components/auto-grow-textarea';
import useDetailsStep from '../hooks/use-details-step';
import useStepAction, { type StepActionProps } from '../hooks/use-step-action';
import {
	getAiUsageOptions,
	getProductsOfferedOptions,
	getServicesOfferedOptions,
} from '../lib/options';
import type { DetailsField } from '../hooks/use-agency-details-validation';
import type { SignupData } from '../lib/signup-data';
import type { MutableRefObject } from 'react';

const REQUIRED_FIELDS: DetailsField[] = [ 'servicesOffered' ];

type Props = StepActionProps & {
	initialData: SignupData;
	onContinue: ( data: SignupData ) => void;
	// Filled in with this step's current answers, so going back to an
	// earlier step (from the step header) keeps them.
	draftRef: MutableRefObject< ( () => Partial< SignupData > ) | null >;
};

export default function ServicesStep( {
	initialData,
	onContinue,
	draftRef,
	submitRef,
	onBusyChange,
}: Props ) {
	const translate = useTranslate();
	const { data, errors, update, handleSubmit, formRef, isBusy } = useDetailsStep(
		initialData,
		REQUIRED_FIELDS,
		onContinue
	);
	useStepAction( { submitRef, onBusyChange }, handleSubmit, isBusy );
	draftRef.current = () => data;

	const toggleProduct = ( value: string, checked: boolean ) =>
		update(
			'productsOffered',
			checked
				? [ ...data.productsOffered, value ]
				: data.productsOffered.filter( ( v ) => v !== value )
		);

	return (
		<div ref={ formRef }>
			<Form
				className="a4a-signup-v3-step a4a-signup-v3-details"
				title={ translate( 'What does your agency do?' ) }
				description={ translate( 'This helps us recommend clients and tools.' ) }
			>
				<div className="a4a-signup-v3-full-row">
					<FormField error={ errors.servicesOffered } label={ translate( 'Services you offer' ) }>
						<ul className="a4a-signup-v3-checklist">
							{ getServicesOfferedOptions().map( ( option ) => (
								<li key={ option.value }>
									<CheckboxControl
										__nextHasNoMarginBottom
										label={ option.label }
										checked={ data.servicesOffered.includes( option.value ) }
										onChange={ ( checked ) =>
											update(
												'servicesOffered',
												checked
													? [ ...data.servicesOffered, option.value ]
													: data.servicesOffered.filter( ( v ) => v !== option.value )
											)
										}
									/>
								</li>
							) ) }
						</ul>
						{ data.servicesOffered.includes( 'other' ) && (
							<AutoGrowTextarea
								className="a4a-signup-v3-services-other"
								aria-label={ translate( 'Other services' ) }
								placeholder={ translate( 'What else do you offer?' ) }
								value={ data.servicesOther }
								onChange={ ( value ) => update( 'servicesOther', value ) }
								focusOnMount
							/>
						) }
					</FormField>
				</div>

				<div className="a4a-signup-v3-full-row">
					<FormField label={ translate( 'Automattic products you use with clients' ) }>
						<ul className="a4a-signup-v3-checklist">
							{ getProductsOfferedOptions().map( ( option ) => (
								<li key={ option.value }>
									<CheckboxControl
										__nextHasNoMarginBottom
										label={ option.label }
										checked={ data.productsOffered.includes( option.value ) }
										onChange={ ( checked ) => toggleProduct( option.value, checked ) }
									/>
								</li>
							) ) }
						</ul>
					</FormField>
				</div>

				<div className="a4a-signup-v3-full-row">
					<FormField label={ translate( 'How do you use AI in your work today?' ) }>
						<RadioControl
							className="a4a-signup-v3-radio-grid"
							hideLabelFromVision
							label={ translate( 'How do you use AI in your work today?' ) }
							selected={ data.aiUsage }
							options={ getAiUsageOptions() }
							onChange={ ( value ) => update( 'aiUsage', value ) }
						/>
					</FormField>
				</div>
			</Form>
		</div>
	);
}
