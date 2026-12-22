import { Button, CheckboxControl, SelectControl, TextControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { plus } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { Fragment } from 'react';
import { CardDivider } from '../../../../components/card';
import { Text } from '../../../../components/text';
import {
	getFieldLabel,
	getKeyLabel,
	getOperatorLabel,
	getOperatorsForField,
} from '../../utils/matchers';
import { createCondition, isListOp } from '../../utils/rule-form';
import FieldError from '../field-error';
import type { ConditionDraft } from '../../utils/rule-form';
import type { EdgeRuleMatchers } from '@automattic/api-core';

interface ConditionBuilderProps {
	conditions: ConditionDraft[];
	matchers: EdgeRuleMatchers[ 'fields' ];
	errors: Record< string, string >;
	disabled?: boolean;
	/**
	 * The fewest conditions the rule takes. Conditions past it can be removed.
	 */
	minConditions?: number;
	/**
	 * Whether the rule takes condition groups, which `starts with one of` needs.
	 */
	allowGroups?: boolean;
	onChange: ( conditions: ConditionDraft[] ) => void;
}

function ConditionRow( {
	condition,
	index,
	matchers,
	errors,
	disabled,
	canRemove,
	allowGroups,
	onChange,
	onRemove,
}: {
	condition: ConditionDraft;
	index: number;
	matchers: EdgeRuleMatchers[ 'fields' ];
	errors: Record< string, string >;
	disabled?: boolean;
	canRemove: boolean;
	allowGroups: boolean;
	onChange: ( condition: ConditionDraft ) => void;
	onRemove: () => void;
} ) {
	const matcher = matchers[ condition.field ];
	const isKeyed = !! matcher?.keyed || !! condition.key;
	const ops = getOperatorsForField( matcher?.ops, allowGroups );
	const error = ( name: string ) => errors[ `conditions.${ index }.${ name }` ];
	const errorId = ( name: string ) => `edge-rule-condition-${ condition.id }-${ name }-error`;

	const onFieldChange = ( field: string ) => {
		const fieldOps = getOperatorsForField( matchers[ field ]?.ops, allowGroups );
		onChange( {
			...condition,
			field,
			key: matchers[ field ]?.keyed ? condition.key : '',
			op: fieldOps.includes( condition.op ) ? condition.op : ( fieldOps[ 0 ] ?? '' ),
		} );
	};

	return (
		<Stack direction="column" gap="md">
			<Stack gap="sm" align="center" justify="space-between">
				<Text weight={ 500 }>
					{ sprintf(
						/* translators: %d: condition number, e.g. 2 */
						__( 'Condition %d' ),
						index + 1
					) }
				</Text>
				{ canRemove && (
					<Button
						variant="tertiary"
						size="compact"
						isDestructive
						disabled={ disabled }
						onClick={ onRemove }
						aria-label={ sprintf(
							/* translators: %d: condition number, e.g. 2 */
							__( 'Remove condition %d' ),
							index + 1
						) }
						__next40pxDefaultSize
					>
						{ __( 'Remove' ) }
					</Button>
				) }
			</Stack>
			<Stack gap="md" align="flex-start" justify="center" wrap="wrap">
				<SelectControl
					label={ __( 'Matches on' ) }
					value={ condition.field }
					options={ [
						...( matcher
							? []
							: [ { value: condition.field, label: getFieldLabel( condition.field ) } ] ),
						...Object.keys( matchers ).map( ( field ) => ( {
							value: field,
							label: getFieldLabel( field ),
						} ) ),
					] }
					disabled={ disabled }
					onChange={ onFieldChange }
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
				{ isKeyed && (
					<Stack direction="column" gap="xs">
						<TextControl
							label={ getKeyLabel( condition.field ) }
							value={ condition.key }
							disabled={ disabled }
							aria-invalid={ !! error( 'key' ) }
							aria-describedby={ error( 'key' ) ? errorId( 'key' ) : undefined }
							onChange={ ( key ) => onChange( { ...condition, key } ) }
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
						<FieldError id={ errorId( 'key' ) } message={ error( 'key' ) } />
					</Stack>
				) }
				<SelectControl
					label={ __( 'How' ) }
					value={ condition.op }
					options={ ( ops.includes( condition.op ) ? ops : [ condition.op, ...ops ] ).map(
						( op ) => ( { value: op, label: getOperatorLabel( op ) } )
					) }
					disabled={ disabled }
					onChange={ ( op ) => onChange( { ...condition, op } ) }
					__next40pxDefaultSize
					__nextHasNoMarginBottom
				/>
				{ condition.op !== 'exists' && (
					<Stack direction="column" gap="xs" style={ { flex: 1, minWidth: 200 } }>
						<TextControl
							label={ __( 'Value' ) }
							help={ isListOp( condition.op ) ? __( 'Separate values with commas.' ) : undefined }
							value={ condition.value }
							disabled={ disabled }
							aria-invalid={ !! error( 'value' ) }
							aria-describedby={ error( 'value' ) ? errorId( 'value' ) : undefined }
							onChange={ ( value ) => onChange( { ...condition, value } ) }
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
						<FieldError id={ errorId( 'value' ) } message={ error( 'value' ) } />
					</Stack>
				) }
			</Stack>
			<CheckboxControl
				label={ __( 'Not: match requests where this is not true' ) }
				checked={ condition.negate }
				disabled={ disabled }
				onChange={ ( negate ) => onChange( { ...condition, negate } ) }
				__nextHasNoMarginBottom
			/>
			<FieldError
				message={ error( 'field' ) ?? error( 'op' ) ?? errors[ `conditions.${ index }` ] }
			/>
		</Stack>
	);
}

/**
 * One flat list of conditions that must all match.
 */
export default function ConditionBuilder( {
	conditions,
	matchers,
	errors,
	disabled,
	minConditions = 1,
	allowGroups = false,
	onChange,
}: ConditionBuilderProps ) {
	const update = ( index: number, condition: ConditionDraft ) =>
		onChange( conditions.map( ( c, i ) => ( i === index ? condition : c ) ) );

	return (
		<Stack direction="column" gap="lg">
			{ conditions.map( ( condition, index ) => (
				<Fragment key={ condition.id }>
					{ index > 0 && <CardDivider /> }
					<ConditionRow
						condition={ condition }
						index={ index }
						matchers={ matchers }
						errors={ errors }
						disabled={ disabled }
						canRemove={ conditions.length > minConditions }
						allowGroups={ allowGroups }
						onChange={ ( changed ) => update( index, changed ) }
						onRemove={ () => onChange( conditions.filter( ( _, i ) => i !== index ) ) }
					/>
				</Fragment>
			) ) }
			<FieldError message={ errors.conditions } />
			<Stack gap="sm" align="center" justify="flex-start">
				<Button
					variant="secondary"
					icon={ plus }
					disabled={ disabled }
					onClick={ () => onChange( [ ...conditions, createCondition() ] ) }
					__next40pxDefaultSize
				>
					{ __( 'Add condition' ) }
				</Button>
			</Stack>
		</Stack>
	);
}
