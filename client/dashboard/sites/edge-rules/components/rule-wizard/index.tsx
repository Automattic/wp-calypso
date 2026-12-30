import {
	geoLocationQuery,
	siteDomainsQuery,
	siteEdgeCacheStatusQuery,
	siteEdgeRuleCatalogQuery,
	siteEdgeRuleCreateMutation,
	siteEdgeRuleUpdateMutation,
	siteEdgeRuleValidateMutation,
} from '@automattic/api-queries';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { speak } from '@wordpress/a11y';
import { Button, __experimentalHeading as Heading } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import Breadcrumbs from '../../../../app/breadcrumbs';
import { useIntlLocale, useLocale } from '../../../../app/locale';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import { Notice } from '../../../../components/notice';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { Text } from '../../../../components/text';
import { useRecordEdgeRulesEvent } from '../../hooks/use-record-edge-rules-event';
import { useRuleWizardEvents } from '../../hooks/use-rule-wizard-events';
import { getCountryName } from '../../utils/countries';
import { describeRule, getRuleTypeLabel } from '../../utils/describe-rule';
import { getLockoutRisk, getVisitorIp } from '../../utils/lockout';
import { getAvailablePresets } from '../../utils/presets';
import {
	buildRuleDefinition,
	createCondition,
	generateRuleName,
	getDefaultFormData,
	getErrorsAfterEdit,
	getFormDataFromRule,
	getRequiredFieldErrors,
	getRuleFormErrors,
	getRuleOrderToSave,
	getWizardCatalogEntries,
	hasErrors,
} from '../../utils/rule-form';
import { getSimpleForm } from '../../utils/simple-form';
import ChooseStep from './choose-step';
import LockoutWarning from './lockout-warning';
import ReviewStep from './review-step';
import SetupStep from './setup-step';
import SummaryPanel from './summary-panel';
import './style.scss';
import type { SummaryItem } from './summary-panel';
import type { RulePreset, RulePresetId } from '../../utils/presets';
import type { RuleFormData, RuleFormErrors } from '../../utils/rule-form';
import type { EdgeRule, EdgeRuleDefinition, Site } from '@automattic/api-core';

const STEP_COUNT = 3;

const NO_ERRORS: RuleFormErrors = { fields: {}, general: [] };

function getStepTitle( step: number ) {
	switch ( step ) {
		case 1:
			return __( 'Choose a rule' );
		case 2:
			return __( 'Set it up' );
		default:
			return __( 'Review' );
	}
}

function getWarningMessages( warnings: unknown[] = [] ): string[] {
	return warnings
		.map( ( warning ) => {
			if ( typeof warning === 'string' ) {
				return warning;
			}
			if ( typeof warning === 'object' && warning !== null && 'message' in warning ) {
				return String( warning.message );
			}
			return '';
		} )
		.filter( Boolean );
}

/**
 * Adds a rule, or edits one when `rule` is given. Editing starts at step 2: a rule's
 * type and the domains it applies to can't change.
 */
export default function RuleWizard( { site, rule }: { site: Site; rule?: EdgeRule } ) {
	const isEditing = !! rule;
	const firstStep = isEditing ? 2 : 1;
	const locale = useLocale();
	const intlLocale = useIntlLocale();
	const navigate = useNavigate();
	const isDesktop = useViewportMatch( 'medium' );

	const { data: catalog } = useSuspenseQuery( siteEdgeRuleCatalogQuery( site.ID ) );
	const { data: domains = [] } = useQuery( {
		...siteDomainsQuery( site.ID ),
		select: ( list ) => list.map( ( domain ) => domain.domain ),
	} );
	const { data: isEdgeCacheActive } = useQuery( siteEdgeCacheStatusQuery( site.ID ) );
	const [ visitorIp ] = useState( getVisitorIp );

	const entries = useMemo( () => getWizardCatalogEntries( catalog.catalog ), [ catalog ] );
	const presets = getAvailablePresets( entries );
	const matchers = catalog.matchers?.fields ?? {};
	const keyedFields = Object.keys( matchers ).filter( ( field ) => matchers[ field ].keyed );

	const [ step, setStep ] = useState( firstStep );
	const [ data, setData ] = useState< RuleFormData >( () =>
		rule ? getFormDataFromRule( rule ) : getDefaultFormData()
	);
	const [ presetId, setPresetId ] = useState< RulePresetId | null >( null );
	// Kept apart from the conditions, so that editing them in the builder can't close it.
	const [ isBuilderOpen, setIsBuilderOpen ] = useState( () => ! getSimpleForm( data ) );
	const [ errors, setErrors ] = useState< RuleFormErrors >( NO_ERRORS );
	const [ validated, setValidated ] = useState< {
		definition: EdgeRuleDefinition;
		warnings: string[];
	} | null >( null );
	const [ isLockoutConfirmed, setIsLockoutConfirmed ] = useState( false );

	const entry = entries.find( ( item ) => item.rule_key === data.ruleKey );

	const { data: geo, isFetching: isCheckingCountry } = useQuery( {
		...geoLocationQuery(),
		enabled: data.ruleKey === 'managed.security_fence',
		staleTime: Infinity,
		retry: false,
	} );
	const visitorCountry = geo?.country_short || undefined;
	const lockoutRisk = getLockoutRisk( data, { ip: visitorIp, country: visitorCountry } );
	const isSaveBlocked =
		( lockoutRisk !== null && ! isLockoutConfirmed ) ||
		( isCheckingCountry && data.ruleKey === 'managed.security_fence' );

	const stepHeadingRef = useRef< HTMLHeadingElement >( null );
	const isFirstRender = useRef( true );
	useEffect( () => {
		if ( isFirstRender.current ) {
			isFirstRender.current = false;
			return;
		}
		stepHeadingRef.current?.focus();
	}, [ step ] );

	const validateMutation = useMutation( siteEdgeRuleValidateMutation( site.ID ) );
	const recordEvent = useRecordEdgeRulesEvent( site.ID );
	const createOptions = withSnackbar( siteEdgeRuleCreateMutation( site.ID ), {
		success: __( 'Rule added.' ),
	} );
	const createMutation = useMutation( {
		...createOptions,
		onSuccess: ( ...args ) => {
			recordEvent( 'calypso_dashboard_edge_rules_rule_created', {
				rule_key: args[ 1 ].rule_key,
				preset: presetId ?? undefined,
			} );
			return createOptions.onSuccess?.( ...args );
		},
	} );
	const updateOptions = withSnackbar( siteEdgeRuleUpdateMutation( site.ID ), {
		success: __( 'Rule updated.' ),
	} );
	const updateMutation = useMutation( {
		...updateOptions,
		onSuccess: ( ...args ) => {
			recordEvent( 'calypso_dashboard_edge_rules_rule_edited', { rule_key: rule?.rule_key } );
			return updateOptions.onSuccess?.( ...args );
		},
	} );
	const isBusy = validateMutation.isPending || createMutation.isPending || updateMutation.isPending;

	useRuleWizardEvents( {
		siteId: site.ID,
		isEditing,
		step,
		ruleKey: data.ruleKey,
		presetId,
		isSavingOrSaved:
			createMutation.isPending ||
			createMutation.isSuccess ||
			updateMutation.isPending ||
			updateMutation.isSuccess,
	} );

	const listPath = `/sites/${ site.slug }/edge-rules`;

	const edit = ( edits: Partial< RuleFormData > ) => {
		setData( ( current ) => ( { ...current, ...edits } ) );
		setErrors( ( current ) => getErrorsAfterEdit( current, data, edits ) );
		setValidated( null );
		setIsLockoutConfirmed( false );
	};

	const goToStep = ( next: number ) => {
		setErrors( NO_ERRORS );
		setStep( next );
	};

	const showServerErrors = ( error: unknown ) => {
		const serverErrors = getRuleFormErrors( error );
		setErrors( serverErrors );
		if ( Object.keys( serverErrors.fields ).length > 0 ) {
			setStep( 2 );
		}
	};

	const startWith = ( formData: RuleFormData, nextPresetId: RulePresetId | null ) => {
		edit( { ...formData, description: data.description } );
		setPresetId( nextPresetId );
		setIsBuilderOpen( ! nextPresetId || ! getSimpleForm( formData ) );
	};

	const onChoose = ( ruleKey: string ) => {
		if ( ruleKey !== data.ruleKey || presetId ) {
			startWith( getDefaultFormData( ruleKey ), null );
		}
		goToStep( 2 );
	};

	/**
	 * Goes back to the preset's simple form, unless the builder has conditions it can't show.
	 */
	const closeBuilderIfUnused = ( preset: RulePreset ) => {
		const filled = data.conditions.filter(
			( { op, key, value } ) => op === 'exists' || key.trim() || value.trim()
		);
		const conditions = filled.length ? filled : preset.getFormData( visitorIp ).conditions;
		if ( getSimpleForm( { ruleKey: data.ruleKey, conditions } ) === preset.id ) {
			edit( { conditions } );
			setIsBuilderOpen( false );
		}
	};

	const onChoosePreset = ( preset: RulePreset ) => {
		if ( preset.id !== presetId ) {
			startWith( preset.getFormData( visitorIp ), preset.id );
		} else if ( isBuilderOpen ) {
			closeBuilderIfUnused( preset );
		}
		goToStep( 2 );
	};

	const validate = ( formData: RuleFormData, onValid?: () => void ) => {
		if ( ! entry ) {
			return;
		}
		const requiredErrors = getRequiredFieldErrors( formData, keyedFields );
		if ( hasErrors( requiredErrors ) ) {
			setErrors( requiredErrors );
			setStep( 2 );
			return;
		}

		const definition = buildRuleDefinition( formData, entry, keyedFields );
		validateMutation.mutate(
			{
				rule_key: formData.ruleKey,
				rule_definition: definition,
				scope: formData.scope,
				...( formData.scope === 'domain' && { domain_name: formData.domainName } ),
			},
			{
				onSuccess: ( response ) => {
					if ( ! response.valid ) {
						setErrors( {
							fields: {},
							general: [ __( 'This rule isn’t valid. Check its settings and try again.' ) ],
						} );
						return;
					}
					setValidated( {
						definition: response.normalized_rule_definition ?? definition,
						warnings: getWarningMessages( response.warnings ),
					} );
					goToStep( 3 );
					onValid?.();
				},
				onError: showServerErrors,
			}
		);
	};

	const onContinue = () => validate( data );

	const onAddVisitorException = () => {
		if ( ! visitorIp ) {
			return;
		}
		const next = {
			...data,
			conditions: [
				...data.conditions,
				createCondition( { field: 'ip.src', op: 'eq', negate: true, value: visitorIp } ),
			],
		};
		edit( next );
		setIsBuilderOpen( true );
		validate( next, () => {
			stepHeadingRef.current?.focus();
			speak( __( 'Your IP address was left out of this rule.' ) );
		} );
	};

	const onSave = () => {
		if ( ! validated || isSaveBlocked ) {
			return;
		}
		const description = data.description.trim();
		const onSuccess = () => navigate( { to: listPath } );
		const ruleOrder = getRuleOrderToSave( data.ruleKey, rule?.rule_order );

		if ( rule ) {
			updateMutation.mutate(
				{
					rule: rule.atomic_edge_rule_id,
					data: {
						rule_definition: validated.definition,
						description,
						...( ruleOrder !== undefined && { rule_order: ruleOrder } ),
					},
				},
				{ onSuccess, onError: showServerErrors }
			);
			return;
		}

		createMutation.mutate(
			{
				rule_key: data.ruleKey,
				rule_name: generateRuleName( data.ruleKey ),
				rule_definition: validated.definition,
				scope: data.scope,
				...( data.scope === 'domain' && { domain_name: data.domainName } ),
				...( description && { description } ),
				...( ruleOrder !== undefined && { rule_order: ruleOrder } ),
			},
			{ onSuccess, onError: showServerErrors }
		);
	};

	const scopeLabel =
		data.scope === 'domain' && data.domainName
			? sprintf(
					/* translators: %s: domain name */
					__( 'Applies to %s' ),
					data.domainName
				)
			: __( 'Applies to all domains' );

	const sentence = entry
		? describeRule(
				{
					rule_key: data.ruleKey,
					rule_name: '',
					rule_definition: validated?.definition ?? buildRuleDefinition( data, entry, keyedFields ),
				},
				locale
			)
		: '';

	const summaryItems: SummaryItem[] = [
		{
			label: __( 'Rule' ),
			value: data.ruleKey ? getRuleTypeLabel( data.ruleKey ) : __( 'Not chosen yet' ),
			step: 1,
			stepLabel: __( 'Change the rule type' ),
		},
		...( data.ruleKey && step > 1
			? [
					{
						label: __( 'What it does' ),
						value: hasErrors( getRequiredFieldErrors( data, keyedFields ) )
							? __( 'Not set up yet' )
							: sentence,
						step: 2,
						stepLabel: __( 'Change the rule’s settings' ),
					},
					{
						label: __( 'Apply to' ),
						value:
							data.scope === 'domain' && data.domainName ? data.domainName : __( 'All domains' ),
						step: 2,
						stepLabel: __( 'Change which domains the rule applies to' ),
					},
				]
			: [] ),
	];

	const renderStep = () => {
		if ( step === 1 ) {
			return (
				<ChooseStep
					presets={ presets }
					entries={ entries }
					isBuildingOwn={ !! data.ruleKey && ! presetId }
					onChoosePreset={ onChoosePreset }
					onChoose={ onChoose }
				/>
			);
		}
		if ( ! entry ) {
			return (
				<Notice variant="error">
					{ __( 'This rule type isn’t available anymore. Choose another one.' ) }
				</Notice>
			);
		}
		if ( step === 2 ) {
			return (
				<SetupStep
					data={ data }
					entry={ entry }
					matchers={ matchers }
					domains={ domains }
					isEditing={ isEditing }
					isEdgeCacheOff={ isEdgeCacheActive === false }
					visitorIp={ visitorIp }
					ruleKeyOptions={ presets.find( ( { id } ) => id === presetId )?.ruleKeyOptions }
					simpleForm={ isBuilderOpen ? null : getSimpleForm( data ) }
					errors={ errors.fields }
					disabled={ isBusy }
					onChange={ edit }
					onOpenBuilder={ () => setIsBuilderOpen( true ) }
				/>
			);
		}
		return (
			<ReviewStep
				sentence={ sentence }
				scopeLabel={ scopeLabel }
				warnings={ validated?.warnings ?? [] }
				lockoutWarning={
					lockoutRisk && (
						<LockoutWarning
							risk={ lockoutRisk }
							ip={ visitorIp }
							countryName={
								( visitorCountry && getCountryName( visitorCountry, intlLocale ) ) ||
								geo?.country_long
							}
							confirmed={ isLockoutConfirmed }
							disabled={ isBusy }
							onConfirm={ setIsLockoutConfirmed }
							onAddException={ visitorIp ? onAddVisitorException : undefined }
						/>
					)
				}
				description={ data.description }
				disabled={ isBusy }
				onDescriptionChange={ ( description ) =>
					setData( ( current ) => ( { ...current, description } ) )
				}
			/>
		);
	};

	return (
		<PageLayout
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ isEditing ? __( 'Edit edge rule' ) : __( 'Add edge rule' ) }
				/>
			}
		>
			<Stack
				direction={ isDesktop ? 'row' : 'column' }
				gap="xl"
				align="flex-start"
				justify="flex-start"
			>
				<Stack direction="column" gap="lg" style={ { flex: 2, minWidth: 0 } }>
					<Card>
						<CardBody>
							<Stack direction="column" gap="lg">
								<Stack direction="column" gap="xs">
									<Text variant="body-sm" tone="muted">
										{ sprintf(
											/* translators: %1$d: current step number, %2$d: number of steps */
											__( 'Step %1$d of %2$d' ),
											step,
											STEP_COUNT
										) }
									</Text>
									<Heading
										ref={ stepHeadingRef }
										className="edge-rule-wizard__step-heading"
										tabIndex={ -1 }
										level={ 2 }
										size={ 20 }
										weight={ 500 }
									>
										{ getStepTitle( step ) }
									</Heading>
								</Stack>
								{ errors.general.length > 0 && (
									<Notice variant="error">
										<Stack direction="column" gap="xs">
											{ errors.general.map( ( message ) => (
												<span key={ message }>{ message }</span>
											) ) }
										</Stack>
									</Notice>
								) }
								{ renderStep() }
								<ButtonStack justify="flex-end">
									{ step > firstStep ? (
										<Button
											variant="tertiary"
											disabled={ isBusy }
											onClick={ () => goToStep( step - 1 ) }
											__next40pxDefaultSize
										>
											{ __( 'Back' ) }
										</Button>
									) : (
										<Button
											variant="tertiary"
											disabled={ isBusy }
											onClick={ () => navigate( { to: listPath } ) }
											__next40pxDefaultSize
										>
											{ __( 'Cancel' ) }
										</Button>
									) }
									{ step === 2 && (
										<Button
											variant="primary"
											isBusy={ validateMutation.isPending }
											disabled={ isBusy || ! entry }
											onClick={ onContinue }
											__next40pxDefaultSize
										>
											{ __( 'Continue' ) }
										</Button>
									) }
									{ step === 3 && (
										<Button
											variant="primary"
											isBusy={ createMutation.isPending || updateMutation.isPending }
											disabled={ isBusy || ! validated || isSaveBlocked }
											onClick={ onSave }
											__next40pxDefaultSize
										>
											{ isEditing ? __( 'Save changes' ) : __( 'Add rule' ) }
										</Button>
									) }
								</ButtonStack>
							</Stack>
						</CardBody>
					</Card>
				</Stack>
				<div style={ { flex: 1, minWidth: 0, width: isDesktop ? undefined : '100%' } }>
					<SummaryPanel
						items={ summaryItems }
						currentStep={ step }
						firstStep={ firstStep }
						disabled={ isBusy }
						onStepClick={ goToStep }
					/>
				</div>
			</Stack>
		</PageLayout>
	);
}
