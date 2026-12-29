import { BaseControl, Button, SelectControl, TextControl } from '@wordpress/components';
import { useResizeObserver } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { plus, trash } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { Fragment, useRef, useState } from 'react';
import { Text } from '../../../../components/text';
import { getListValueError } from '../../utils/list-values';
import {
	getFieldLabel,
	getKeyLabel,
	getOperatorLabel,
	getOperatorsForField,
} from '../../utils/matchers';
import { createCondition, isListOp } from '../../utils/rule-form';
import FieldError from '../field-error';
import ListField, { CountryListField } from '../list-field';
import type { ConditionDraft } from '../../utils/rule-form';
import type { EdgeRuleMatchers } from '@automattic/api-core';

import './style.scss';

/**
 * The narrowest the builder can be with each condition on one row.
 */
const MIN_ROW_WIDTH = 535;

/**
 * Ends the value of the options for negated operators.
 */
const NEGATED_SUFFIX = ':not';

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
	 * Whether the rule takes condition groups, which the `one of` operators for text need.
	 */
	allowGroups?: boolean;
	onChange: ( conditions: ConditionDraft[] ) => void;
}

function normalizeListValue( field: string, value: string ) {
	return field === 'geo.asn' ? value.replace( /^AS(?=\d+$)/i, '' ) : value;
}

function ConditionValue( {
	condition,
	error,
	errorId,
	disabled,
	onChange,
}: {
	condition: ConditionDraft;
	error?: string;
	errorId: string;
	disabled?: boolean;
	onChange: ( value: string ) => void;
} ) {
	const { field, op, value } = condition;

	if ( isListOp( op ) ) {
		const listProps = {
			value,
			error,
			disabled,
			getValueError: ( item: string ) => getListValueError( field, op, item ),
			onChange,
		};
		return field === 'geo.country' ? (
			<CountryListField
				label={ __( 'Countries' ) }
				help={ __( 'Search by name.' ) }
				{ ...listProps }
			/>
		) : (
			<ListField
				label={ __( 'Values' ) }
				normalize={ ( text ) => normalizeListValue( field, text ) }
				{ ...listProps }
			/>
		);
	}

	return (
		<Stack direction="column" gap="xs">
			<TextControl
				label={ __( 'Value' ) }
				value={ value }
				disabled={ disabled }
				aria-invalid={ !! error }
				aria-describedby={ error ? errorId : undefined }
				onChange={ onChange }
				__next40pxDefaultSize
				__nextHasNoMarginBottom
			/>
			<FieldError id={ errorId } message={ error } />
		</Stack>
	);
}

function ConditionRow( {
	condition,
	index,
	matchers,
	errors,
	disabled,
	isStacked,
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
	isStacked: boolean;
	canRemove: boolean;
	allowGroups: boolean;
	onChange: ( condition: ConditionDraft ) => void;
	onRemove: () => void;
} ) {
	const matcher = matchers[ condition.field ];
	const isKeyed = !! matcher?.keyed || !! condition.key;
	const ops = getOperatorsForField( condition.field, matcher?.ops, allowGroups );
	const error = ( name: string ) => errors[ `conditions.${ index }.${ name }` ];
	const errorId = ( name: string ) => `edge-rule-condition-${ condition.id }-${ name }-error`;

	const onFieldChange = ( field: string ) => {
		const fieldOps = getOperatorsForField( field, matchers[ field ]?.ops, allowGroups );
		const isCountryChange = field === 'geo.country' || condition.field === 'geo.country';
		onChange( {
			...condition,
			field,
			key: matchers[ field ]?.keyed ? condition.key : '',
			op: fieldOps.includes( condition.op ) ? condition.op : ( fieldOps[ 0 ] ?? '' ),
			value: isCountryChange ? '' : condition.value,
		} );
	};

	return (
		<div
			role="group"
			aria-label={ sprintf(
				/* translators: %d: condition number, e.g. 2 */
				__( 'Condition %d' ),
				index + 1
			) }
		>
			<Stack direction="column" gap="xs">
				<Stack
					direction={ isStacked ? 'column' : 'row' }
					gap="md"
					align={ isStacked ? 'stretch' : 'flex-start' }
				>
					<div className="edge-rule-condition__field">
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
					</div>
					{ isKeyed && (
						<div className="edge-rule-condition__field">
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
						</div>
					) }
					<div className="edge-rule-condition__field">
						<SelectControl
							label={ __( 'How' ) }
							value={ condition.op + ( condition.negate ? NEGATED_SUFFIX : '' ) }
							options={ ( ops.includes( condition.op ) ? ops : [ condition.op, ...ops ] ).flatMap(
								( op ) => [
									{ value: op, label: getOperatorLabel( op ) },
									{ value: op + NEGATED_SUFFIX, label: getOperatorLabel( op, true ) },
								]
							) }
							disabled={ disabled }
							onChange={ ( option ) =>
								onChange( {
									...condition,
									op: option.replace( NEGATED_SUFFIX, '' ),
									negate: option.endsWith( NEGATED_SUFFIX ),
								} )
							}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
					</div>
					{ ( condition.op !== 'exists' || ! isStacked ) && (
						<div className={ `edge-rule-condition__value${ isKeyed ? ' is-keyed' : '' }` }>
							{ condition.op !== 'exists' && (
								<ConditionValue
									condition={ condition }
									error={ error( 'value' ) }
									errorId={ errorId( 'value' ) }
									disabled={ disabled }
									onChange={ ( value ) => onChange( { ...condition, value } ) }
								/>
							) }
						</div>
					) }
					{ canRemove && (
						<div>
							{ ! isStacked && (
								// Takes the height of the other fields' labels, to line the button up with them.
								<BaseControl.VisualLabel aria-hidden>&nbsp;</BaseControl.VisualLabel>
							) }
							<Button
								icon={ trash }
								label={ sprintf(
									/* translators: %d: condition number, e.g. 2 */
									__( 'Remove condition %d' ),
									index + 1
								) }
								isDestructive
								disabled={ disabled }
								onClick={ onRemove }
								__next40pxDefaultSize
							/>
						</div>
					) }
				</Stack>
				<FieldError
					message={ error( 'field' ) ?? error( 'op' ) ?? errors[ `conditions.${ index }` ] }
				/>
			</Stack>
		</div>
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
	const [ isStacked, setIsStacked ] = useState( false );
	const ref = useResizeObserver( ( [ entry ] ) => {
		if ( entry ) {
			setIsStacked( entry.contentRect.width <= MIN_ROW_WIDTH );
		}
	} );
	const addButtonRef = useRef< HTMLButtonElement >( null );

	const update = ( index: number, condition: ConditionDraft ) =>
		onChange( conditions.map( ( c, i ) => ( i === index ? condition : c ) ) );

	const remove = ( index: number ) => {
		onChange( conditions.filter( ( _, i ) => i !== index ) );
		// The button that had focus goes away with its condition.
		addButtonRef.current?.focus();
	};

	return (
		<Stack ref={ ref } direction="column" gap="lg">
			{ conditions.map( ( condition, index ) => (
				<Fragment key={ condition.id }>
					{ index > 0 && <Text tone="muted">{ __( 'and' ) }</Text> }
					<ConditionRow
						condition={ condition }
						index={ index }
						matchers={ matchers }
						errors={ errors }
						disabled={ disabled }
						isStacked={ isStacked }
						canRemove={ conditions.length > minConditions }
						allowGroups={ allowGroups }
						onChange={ ( changed ) => update( index, changed ) }
						onRemove={ () => remove( index ) }
					/>
				</Fragment>
			) ) }
			<FieldError message={ errors.conditions } />
			<Stack gap="sm" align="center" justify="flex-start">
				<Button
					ref={ addButtonRef }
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
