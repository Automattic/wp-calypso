import { BaseControl, Button, SelectControl } from '@wordpress/components';
import { useResizeObserver } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { plus, trash } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Text } from '../../../../components/text';
import { getListValueError } from '../../utils/list-values';
import {
	getFieldLabel,
	getKeyLabel,
	getKeyPlaceholder,
	getOperatorForNewField,
	getOperatorLabel,
	getOperatorsForField,
	getValuePlaceholder,
} from '../../utils/matchers';
import { createCondition, isListOp } from '../../utils/rule-form';
import FieldError from '../field-error';
import ListField, { CountryListField } from '../list-field';
import TextField from '../text-field';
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
	/**
	 * Moves focus to the button that adds a condition, for a builder opened by a button
	 * that goes away.
	 */
	focusOnMount?: boolean;
	onChange: ( conditions: ConditionDraft[] ) => void;
}

function normalizeListValue( field: string, value: string ) {
	return field === 'geo.asn' ? value.replace( /^AS(?=\d+$)/i, '' ) : value;
}

function ConditionValue( {
	condition,
	error,
	disabled,
	onChange,
}: {
	condition: ConditionDraft;
	error?: string;
	disabled?: boolean;
	onChange: ( value: string ) => void;
} ) {
	const { field, op, value } = condition;
	const placeholder = getValuePlaceholder( field, op );

	if ( isListOp( op ) ) {
		const listProps = {
			value,
			error,
			disabled,
			getValueError: ( item: string ) => getListValueError( field, op, item ),
			onChange,
		};
		return field === 'geo.country' ? (
			<CountryListField label={ __( 'Countries' ) } { ...listProps } />
		) : (
			<ListField
				label={ __( 'Values' ) }
				placeholder={ placeholder }
				normalize={ ( text ) => normalizeListValue( field, text ) }
				{ ...listProps }
			/>
		);
	}

	return (
		<TextField
			label={ __( 'Value' ) }
			help={
				field === 'http.path' && op === 'eq' ? __( 'The slash at the end matters.' ) : undefined
			}
			placeholder={ placeholder }
			value={ value }
			error={ error }
			disabled={ disabled }
			onChange={ onChange }
		/>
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

	const onFieldChange = ( field: string ) => {
		const fieldOps = getOperatorsForField( field, matchers[ field ]?.ops, allowGroups );
		const isCountryChange = field === 'geo.country' || condition.field === 'geo.country';
		onChange( {
			...condition,
			field,
			key: matchers[ field ]?.keyed ? condition.key : '',
			op: getOperatorForNewField( field, fieldOps, condition.op ),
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
							<TextField
								label={ getKeyLabel( condition.field ) }
								placeholder={ getKeyPlaceholder( condition.field ) }
								value={ condition.key }
								error={ error( 'key' ) }
								disabled={ disabled }
								onChange={ ( key ) => onChange( { ...condition, key } ) }
							/>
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
	focusOnMount = false,
	onChange,
}: ConditionBuilderProps ) {
	const [ isStacked, setIsStacked ] = useState( false );
	const ref = useResizeObserver( ( [ entry ] ) => {
		if ( entry ) {
			setIsStacked( entry.contentRect.width <= MIN_ROW_WIDTH );
		}
	} );
	const addButtonRef = useRef< HTMLButtonElement >( null );

	useEffect( () => {
		if ( focusOnMount ) {
			addButtonRef.current?.focus();
		}
	}, [ focusOnMount ] );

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
