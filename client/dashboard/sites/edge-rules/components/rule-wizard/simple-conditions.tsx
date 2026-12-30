import { RadioControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { getListValueError } from '../../utils/list-values';
import { getValuePlaceholder } from '../../utils/matchers';
import { CONTAINS_ANY_OP } from '../../utils/rule-form';
import ListField, { CountryListField } from '../list-field';
import TextField from '../text-field';
import type { ConditionDraft } from '../../utils/rule-form';
import type { SimpleForm } from '../../utils/simple-form';

interface SimpleConditionProps {
	condition: ConditionDraft;
	errors: Record< string, string >;
	disabled?: boolean;
	onChange: ( condition: ConditionDraft ) => void;
}

function getConditionError( errors: Record< string, string > ) {
	return (
		errors[ 'conditions.0.value' ] ??
		errors[ 'conditions.0.op' ] ??
		errors[ 'conditions.0.field' ] ??
		errors[ 'conditions.0' ] ??
		errors.conditions
	);
}

export function OldPathField( { condition, errors, disabled, onChange }: SimpleConditionProps ) {
	return (
		<TextField
			label={ __( 'Old path' ) }
			help={ __(
				'Starts with a slash. Only this exact path is redirected, so the slash at the end matters too.'
			) }
			placeholder="/old-page/"
			value={ condition.value }
			error={ getConditionError( errors ) }
			disabled={ disabled }
			onChange={ ( value ) => onChange( { ...condition, value } ) }
		/>
	);
}

function PageFields( { condition, errors, disabled, onChange }: SimpleConditionProps ) {
	return (
		<>
			<TextField
				label={ __( 'Path' ) }
				help={
					condition.op === 'eq'
						? __(
								'Starts with a slash. The slash at the end matters too: /my-account/ and /my-account are different paths.'
							)
						: __(
								'Starts with a slash. Add one at the end too: without it, /my-account also matches /my-account-help/.'
							)
				}
				placeholder="/my-account/"
				value={ condition.value }
				error={ getConditionError( errors ) }
				disabled={ disabled }
				onChange={ ( value ) => onChange( { ...condition, value } ) }
			/>
			<RadioControl
				label={ __( 'What to keep out of the cache' ) }
				selected={ condition.op }
				options={ [
					{ value: 'eq', label: __( 'Only this page' ) },
					{ value: 'starts_with', label: __( 'This page and everything under it' ) },
				] }
				disabled={ disabled }
				onChange={ ( op ) => onChange( { ...condition, op } ) }
			/>
		</>
	);
}

export function getSimpleFormTitle( form: SimpleForm ) {
	switch ( form ) {
		case 'redirect_old_url':
			return __( 'Old and new address' );
		case 'never_cache':
			return __( 'Which page' );
		case 'countries':
			return __( 'Which countries' );
		case 'block_ips':
			return __( 'Which addresses' );
		case 'block_bot':
			return __( 'Which bots' );
	}
}

/**
 * The fields for a rule's only condition, made for one task.
 */
export default function SimpleConditions( {
	form,
	...props
}: SimpleConditionProps & { form: Exclude< SimpleForm, 'redirect_old_url' > } ) {
	const { condition, errors, disabled, onChange } = props;
	const listProps = {
		placeholder: getValuePlaceholder( condition.field, condition.op ),
		value: condition.value,
		error: getConditionError( errors ),
		disabled,
		getValueError: ( item: string ) => getListValueError( condition.field, condition.op, item ),
		onChange: ( value: string ) => onChange( { ...condition, value } ),
	};

	switch ( form ) {
		case 'never_cache':
			return <PageFields { ...props } />;
		case 'countries':
			return <CountryListField label={ __( 'Countries' ) } { ...listProps } />;
		case 'block_ips':
			return (
				<ListField
					label={ __( 'IP addresses' ) }
					help={ __(
						'Addresses or ranges, such as 203.0.113.10 or 198.51.100.0/24. Separate them with commas or the Enter key.'
					) }
					{ ...listProps }
				/>
			);
		case 'block_bot':
			return (
				<ListField
					label={ __( 'Bot names' ) }
					help={ __(
						'Parts of the bots’ user agents. Enter names that only the bots use: a common word, such as Mozilla, matches most visitors. Separate them with commas or the Enter key.'
					) }
					{ ...listProps }
					onChange={ ( value ) => onChange( { ...condition, op: CONTAINS_ANY_OP, value } ) }
				/>
			);
	}
}
