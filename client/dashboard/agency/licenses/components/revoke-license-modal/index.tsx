import {
	a4aFeedbackSurveyMutation,
	activeAgencyQuery,
	jetpackAgencyLicenseRevokeMutation,
} from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, CheckboxControl, TextareaControl } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useEffect, useId, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import { useScheduleCall } from '../../../tiers/hooks/use-schedule-call';
import { getChurnReasons } from '../../utils/churn-reasons';
import {
	getLicenseProductName,
	getLicenseStatus,
	getSiteHostname,
	isBundleParent,
	isChildLicense,
	isPressableLicense,
	isWpcomHostingLicense,
} from '../../utils/license-status';
import HostingPlanLoss from '../hosting-plan-loss';
import type { JetpackLicense } from '@automattic/api-core';

interface RevokeLicenseModalProps {
	license: JetpackLicense;
	closeModal?: () => void;
}

export default function RevokeLicenseModal( { license, closeModal }: RevokeLicenseModalProps ) {
	const { recordTracksEvent } = useAnalytics();
	const { data: agency } = useQuery( activeAgencyQuery() );
	const isBundle = isBundleParent( license );
	const revoke = useMutation(
		withSnackbar( jetpackAgencyLicenseRevokeMutation( agency?.id ), {
			success: isBundle
				? __( 'The bundle has been revoked.' )
				: __( 'The license has been revoked.' ),
			error: { source: 'server' },
		} )
	);
	// The modal closes as soon as the revoke lands, so the snackbar has to live
	// on the mutation rather than on the mutate() call.
	const { mutate: fileChurnSurvey } = useMutation(
		withSnackbar( a4aFeedbackSurveyMutation(), {
			error: __( 'We couldn’t send your feedback, but the license was revoked.' ),
		} )
	);
	const { scheduleCall, isLoading: isFetchingScheduleCallLink } = useScheduleCall( agency?.id );

	const isAssignedChild = isChildLicense( license ) && getLicenseStatus( license ) === 'assigned';
	const isHostingLicense = isPressableLicense( license ) || isWpcomHostingLicense( license );
	const surveyId = isHostingLicense ? 'license-cancel-hosting' : 'license-cancel-product';
	const [ isPressableConfirmStep, setIsPressableConfirmStep ] = useState( false );
	const [ reasons, setReasons ] = useState< string[] >( [] );
	const [ comments, setComments ] = useState( '' );
	const reasonsLabelId = useId();

	useEffect( () => {
		recordTracksEvent( 'calypso_a4a_license_list_revoke_dialog_open' );
	}, [ recordTracksEvent ] );

	const toggleReason = ( value: string ) =>
		setReasons( ( current ) =>
			current.includes( value )
				? current.filter( ( item ) => item !== value )
				: [ ...current, value ]
		);

	const submitChurnSurvey = () => {
		if ( ! agency?.id ) {
			return;
		}
		const productName = getLicenseProductName( license );
		const licenseType = license.referral ? 'client' : 'agency';
		const suggestions = reasons.join( ', ' );
		recordTracksEvent( 'calypso_a4a_churn_feedback_submit', {
			agency_id: agency.id,
			survey_id: surveyId,
			comment: comments,
			suggestions,
			cta: 'cancel',
			product: productName,
			type: licenseType,
		} );
		fileChurnSurvey( {
			site_id: agency.id,
			survey_id: surveyId,
			survey_responses: {
				comment: { text: comments },
				suggestions: { text: suggestions },
				cta: 'cancel',
				meta: {
					product_name: productName,
					license_key: license.license_key,
					license_type: licenseType,
				},
			},
		} );
	};

	const handleSpeakWithManager = async () => {
		recordTracksEvent( 'calypso_a4a_churn_feedback_cta_click', {
			agency_id: agency?.id,
			survey_id: surveyId,
			cta: 'speak-with-partner-manager',
		} );
		await scheduleCall();
		closeModal?.();
	};

	const handleRevoke = () => {
		// Classic only asks a second time for the Pressable plan itself.
		if ( license.license_key.startsWith( 'pressable-' ) && ! isPressableConfirmStep ) {
			setIsPressableConfirmStep( true );
			return;
		}
		recordTracksEvent( 'calypso_a4a_license_list_revoke_dialog_revoke' );
		recordTracksEvent( 'calypso_a4a_churn_feedback_cta_click', {
			agency_id: agency?.id,
			survey_id: surveyId,
			cta: 'cancel',
		} );
		revoke.mutate( license.license_key, {
			onSuccess: () => {
				// Only a revoke that went through counts as churn.
				submitChurnSurvey();
				closeModal?.();
			},
		} );
	};

	if ( isPressableConfirmStep ) {
		return (
			<Stack direction="column" gap="xl">
				<Heading level={ 2 } variant="heading-lg">
					{ __( 'Are you sure you want to revoke your Pressable plan?' ) }
				</Heading>
				<Text>
					{ __(
						'If you continue to revoke, you will lose access to all of your Pressable sites. Are you sure you want to proceed?'
					) }
				</Text>
				<ButtonStack justify="flex-end">
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ () => setIsPressableConfirmStep( false ) }
						disabled={ revoke.isPending }
					>
						{ __( 'Go back' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						isDestructive
						isBusy={ revoke.isPending }
						disabled={ revoke.isPending }
						onClick={ handleRevoke }
					>
						{ __( 'Revoke Pressable plan license' ) }
					</Button>
				</ButtonStack>
			</Stack>
		);
	}

	const getRevokeMessage = () => {
		if ( isBundle ) {
			return createInterpolateElement(
				__(
					'Revoking this bundle will cause <productName /> to stop working on your <count /> assigned sites.'
				),
				{
					productName: <strong>{ getLicenseProductName( license ) }</strong>,
					count: <>{ formatNumber( license.quantity ?? 0 ) }</>,
				}
			);
		}
		if ( isAssignedChild ) {
			return createInterpolateElement(
				__(
					'This license will be revoked from <siteUrl />, and a new <productName /> license will be created and added to the bundle.'
				),
				{
					siteUrl: <strong>{ getSiteHostname( license.siteurl ?? '' ) }</strong>,
					productName: <strong>{ getLicenseProductName( license ) }</strong>,
				}
			);
		}
		return __(
			'A revoked license cannot be reused, and the associated site will no longer have access to the provisioned product. You will stop being billed for this license immediately.'
		);
	};

	return (
		<Stack direction="column" gap="xl">
			<Text>{ getRevokeMessage() }</Text>
			<Card>
				<CardBody>
					<Stack direction="column" gap="sm">
						{ license.siteurl && (
							<Text>
								<strong>{ __( 'Site:' ) }</strong>{ ' ' }
								{ /* The span keeps Google Translate from crashing React (react/react#11538). */ }
								<span>
									{ isPressableLicense( license )
										? __( 'Multiple sites use this license' )
										: getSiteHostname( license.siteurl ) }
								</span>
							</Text>
						) }
						<Text>
							<strong>{ __( 'Product:' ) }</strong> { getLicenseProductName( license ) }
						</Text>
						<Text>
							<strong>{ __( 'License:' ) }</strong>{ ' ' }
							<code style={ { wordBreak: 'break-all' } }>{ license.license_key }</code>
						</Text>
					</Stack>
				</CardBody>
			</Card>
			<Text tone="muted">{ __( 'Please note this action cannot be undone.' ) }</Text>
			<Stack direction="column" gap="sm" role="group" aria-labelledby={ reasonsLabelId }>
				<Text variant="heading-md" id={ reasonsLabelId }>
					{ sprintf(
						// translators: %s is the name of the product being revoked.
						__( 'Can you tell us why %s didn’t meet your needs?' ),
						getLicenseProductName( license )
					) }
				</Text>
				{ getChurnReasons().map( ( reason ) => (
					<CheckboxControl
						key={ reason.value }
						__nextHasNoMarginBottom
						label={ reason.label }
						checked={ reasons.includes( reason.value ) }
						onChange={ () => toggleReason( reason.value ) }
						disabled={ revoke.isPending }
					/>
				) ) }
			</Stack>
			<TextareaControl
				__nextHasNoMarginBottom
				label={ __( 'Anything else we should know?' ) }
				placeholder={ __( 'Enter the issues you encountered' ) }
				value={ comments }
				onChange={ setComments }
				disabled={ revoke.isPending }
			/>
			{ isHostingLicense && <HostingPlanLoss license={ license } /> }
			<ButtonStack justify="flex-end">
				<Button
					__next40pxDefaultSize
					variant="tertiary"
					isBusy={ isFetchingScheduleCallLink }
					disabled={ isFetchingScheduleCallLink || revoke.isPending }
					onClick={ handleSpeakWithManager }
				>
					{ __( 'Speak with my Partner Manager' ) }
				</Button>
				<Button
					__next40pxDefaultSize
					variant="primary"
					isDestructive
					isBusy={ revoke.isPending }
					disabled={ revoke.isPending || reasons.length === 0 }
					onClick={ handleRevoke }
				>
					{ isBundle ? __( 'Revoke bundle' ) : __( 'Revoke license' ) }
				</Button>
			</ButtonStack>
		</Stack>
	);
}
