/**
 * The goals step of signup-v3: one multi-select question as a list, ending with an
 * "Other" option that expands into a text field.
 */
import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';
import Form from 'calypso/a8c-for-agencies/components/form';
import ChoiceCards from '../components/choice-cards';
import useStepAction, { type StepActionProps } from '../hooks/use-step-action';
import type { ChoiceOption } from '../lib/options';
import type { MutableRefObject, ReactNode } from 'react';

export type ChoiceStepAnswer = {
	value: string[];
	otherText: string;
};

type Props = StepActionProps & {
	title: string;
	description: string;
	options: ChoiceOption[];
	initialValue: string[];
	initialOtherText: string;
	otherPlaceholder?: string;
	// Small text shown above the Continue button.
	footerNote?: string;
	// Shown above the footer note (the internal flags on the last step).
	beforeFooter?: ReactNode;
	// Selected options keep click order and show their rank.
	ranked?: boolean;
	// The most options that can be picked.
	max?: number;
	// Blocks Continue until at least one option is selected.
	required?: boolean;
	onContinue: ( answer: ChoiceStepAnswer ) => void;
	// While the answers are being submitted.
	isBusy?: boolean;
	// Filled in with this step's current answer, so going back to an earlier
	// step (from the step header) keeps it.
	draftRef: MutableRefObject< ( () => ChoiceStepAnswer ) | null >;
};

export default function ChoiceStep( {
	title,
	description,
	options,
	initialValue,
	initialOtherText,
	otherPlaceholder,
	footerNote,
	beforeFooter,
	ranked,
	max,
	required = false,
	onContinue,
	isBusy = false,
	draftRef,
	submitRef,
	onBusyChange,
}: Props ) {
	const translate = useTranslate();
	const [ value, setValue ] = useState< string[] >( initialValue );
	const [ otherText, setOtherText ] = useState( initialOtherText );
	const [ showRequiredError, setShowRequiredError ] = useState( false );

	const answer = (): ChoiceStepAnswer => ( {
		value,
		// Only keep the free text while "Other" is selected.
		otherText: value.includes( 'other' ) ? otherText : '',
	} );
	draftRef.current = answer;

	const handleContinue = () => {
		if ( required && value.length === 0 ) {
			setShowRequiredError( true );
			return;
		}
		onContinue( answer() );
	};
	useStepAction( { submitRef, onBusyChange }, handleContinue, isBusy );

	return (
		<Form className="a4a-signup-v3-step" title={ title } description={ description }>
			<ChoiceCards
				label={ title }
				options={ options }
				value={ value }
				onChange={ ( next ) => {
					setValue( next );
					setShowRequiredError( false );
				} }
				otherText={ otherText }
				onOtherTextChange={ setOtherText }
				otherPlaceholder={ otherPlaceholder }
				ranked={ ranked }
				max={ max }
			/>

			{ showRequiredError && (
				<p className="a4a-form__error a4a-signup-v3-step-error" role="alert">
					{ translate( 'Select at least one goal to continue.' ) }
				</p>
			) }

			{ beforeFooter }

			{ footerNote && <p className="a4a-signup-v3-step-note">{ footerNote }</p> }
		</Form>
	);
}
